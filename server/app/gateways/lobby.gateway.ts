import {
    DEFAULT_MAX_PLAYERS,
    LOBBY_ERRORS,
    LOBBY_EVENTS,
    LOBBY_REASONS,
    MAX_ACTIVE_LOBBIES,
    SYSTEM_SENDER_ID,
    SYSTEM_SENDER_NAME,
} from '@app/constants/lobby.constants';
import { JoinEvents } from '@app/gateways/join/join.gateway.events';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { LobbyPlayer, LobbyService } from '@app/services/lobby.service';
import { formatError } from '@app/utils/utils';
import { Logger } from '@nestjs/common';
import {
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

interface JoinPayload {
    lobbyId: string;
    userId: string;
    name: string;
    avatar?: string;
    maxPlayers?: number;
    gameId?: string;
    joinSocketId?: string;
}

interface ChatPayload {
    lobbyId: string;
    userId: string;
    message: string;
}

interface LobbyIdPayload {
    lobbyId: string;
}

interface KickPayload extends LobbyIdPayload {
    targetUserId: string;
}

interface LobbyPlayersContainer {
    players: LobbyPlayer[];
}

const ROOM_PREFIX = 'room-';

@WebSocketGateway({ namespace: '/lobby', cors: true })
export class LobbyGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;

    private readonly logger = new Logger(LobbyGateway.name);

    constructor(
        private readonly lobbyService: LobbyService,
        private readonly joinableGameService: JoinableGameService,
    ) {}

    handleConnection(client: Socket) {
        this.logger.log(`Client connected ${client.id}`);
    }

    async handleDisconnect(client: Socket) {
        this.logger.log(`Client disconnected ${client.id}`);
        const entries = this.lobbyService.entries();
        for (const [id, lobby] of entries) {
            const player = lobby.players.find((currentPlayer) => currentPlayer.socketId === client.id);
            if (!player) {
                continue;
            }

            if (player.isOrganizer) {
                this.lobbyService.closeLobby(id);
                const cancelMessage = `${player.name} (organizer) left; the room has been cancelled.`;
                const cancelPayload = { lobbyId: id, reason: LOBBY_REASONS.organizerDisconnected, message: cancelMessage };
                this.server.to(id).emit(LOBBY_EVENTS.cancelled, cancelPayload);
                this.server.to(id).emit(LOBBY_EVENTS.closed, { lobbyId: id });
                await this.safeDeleteJoinableGameByRoomId(id);
            } else {
                const newState = this.lobbyService.leaveLobby(id, client.id);
                const removedOnDc = { userId: player.userId, name: player.name, reason: LOBBY_REASONS.disconnected };
                this.server.to(id).emit(LOBBY_EVENTS.playerRemoved, removedOnDc);
                this.emitLobbyStateOrClosed(id, newState);

                const joinableGameId = this.extractJoinableGameId(id);
                if (joinableGameId) {
                    await this.safeLeaveJoinableGame(joinableGameId, client.id);
                }
            }
            break;
        }
    }

    @SubscribeMessage('create_lobby')
    async handleCreate(client: Socket, payload: JoinPayload) {
        const { lobbyId, userId, name, avatar, maxPlayers, joinSocketId } = payload;
        if (!this.lobbyService.canCreateLobby()) {
            return this.maxLobbyReachedError();
        }

        const assignedLobbyId = this.lobbyService.allocateLobbyId(lobbyId);
        if (!assignedLobbyId) {
            return this.maxLobbyReachedError();
        }

        const player: LobbyPlayer = { socketId: client.id, userId, name, avatar };
        const lobby = this.lobbyService.createLobby(assignedLobbyId, player, maxPlayers ?? DEFAULT_MAX_PLAYERS);
        await this.rebindJoinableGameSocket(assignedLobbyId, joinSocketId, client.id);
        client.join(assignedLobbyId);
        this.server.to(assignedLobbyId).emit(LOBBY_EVENTS.state, lobby);
        this.emitSystemChat(assignedLobbyId, `${name} created the room`);
        return { status: 'ok', lobby };
    }

    @SubscribeMessage('join_lobby')
    async handleJoin(client: Socket, payload: JoinPayload) {
        const { lobbyId, userId, name, avatar, joinSocketId } = payload;
        const player: LobbyPlayer = { socketId: client.id, userId, name, avatar };
        const lobby = this.getLobbyOrError(lobbyId);
        if ('status' in lobby) return lobby;
        if (lobby.locked) return { status: 'error', message: LOBBY_ERRORS.locked };
        const updatedLobbyState = this.lobbyService.joinLobby(lobbyId, player);
        if (!updatedLobbyState) return { status: 'error', message: LOBBY_ERRORS.joinFailed };
        await this.rebindJoinableGameSocket(lobbyId, joinSocketId, client.id);
        client.join(lobbyId);
        this.server.to(lobbyId).emit(LOBBY_EVENTS.state, updatedLobbyState);
        this.emitSystemChat(lobbyId, `${name} joined the room`);
        return { status: 'ok', lobby: updatedLobbyState };
    }

    @SubscribeMessage('leave_lobby')
    async handleLeave(client: Socket, payload: LobbyIdPayload) {
        const { lobbyId } = payload;
        const lobby = this.lobbyService.getLobby(lobbyId);
        const leavingPlayer = lobby?.players.find((currentPlayer) => currentPlayer.socketId === client.id);
        const updatedLobbyState = this.lobbyService.leaveLobby(lobbyId, client.id);
        client.leave(lobbyId);
        if (leavingPlayer) {
            this.server.to(lobbyId).emit(LOBBY_EVENTS.playerRemoved, {
                userId: leavingPlayer.userId,
                name: leavingPlayer.name,
                reason: LOBBY_REASONS.left,
            });
        }
        this.emitLobbyStateOrClosed(lobbyId, updatedLobbyState);

        const joinableGameId = this.extractJoinableGameId(lobbyId);
        if (joinableGameId) {
            await this.joinableGameService.leaveJoinableGame(joinableGameId, client.id);
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }
        return { status: 'ok' };
    }

    @SubscribeMessage('chat_message')
    handleChat(client: Socket, payload: ChatPayload) {
        const { lobbyId, userId, message } = payload;
        const lobby = this.lobbyService.getLobby(lobbyId);
        if (!lobby) return { status: 'error', message: LOBBY_ERRORS.notFound };
        const player = lobby.players.find((currentPlayer) => currentPlayer.userId === userId || currentPlayer.socketId === client.id);
        if (!player) return { status: 'error', message: LOBBY_ERRORS.notMember };
        const authorName = player.name ?? player.userId;
        const chatPayload = {
            userId: player.userId,
            name: authorName,
            message,
            at: new Date().toISOString(),
            lobbyId,
        };

        client.to(lobbyId).emit(LOBBY_EVENTS.chat, chatPayload);
        client.emit(LOBBY_EVENTS.chat, chatPayload);
        return { status: 'ok' };
    }

    @SubscribeMessage('kick_player')
    async handleKick(client: Socket, payload: KickPayload) {
        const { lobbyId, targetUserId } = payload;
        const lobby = this.getLobbyOrError(lobbyId);
        if ('status' in lobby) return lobby;
        const caller = this.getOrganizerOrError(lobby, client.id);
        if ('status' in caller) return caller;
        const kicked = lobby.players.find((currentPlayer) => currentPlayer.userId === targetUserId);

        if (!kicked) return { status: 'error', message: LOBBY_ERRORS.playerNotFound };
        const newState = this.lobbyService.kickPlayer(lobbyId, targetUserId);

        const joinableGameId = this.extractJoinableGameId(lobbyId);
        if (joinableGameId) {
            await this.joinableGameService.leaveJoinableGame(joinableGameId, kicked.socketId);
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }

        this.server.to(kicked.socketId).emit(LOBBY_EVENTS.kicked, { reason: LOBBY_REASONS.kickedByOrganizer });
        const removedPayload = {
            userId: kicked.userId,
            name: kicked.name,
            reason: LOBBY_REASONS.kickedByOrganizer,
            by: caller.userId,
        };
        this.server.to(lobbyId).emit(LOBBY_EVENTS.playerRemoved, removedPayload);
        this.emitLobbyStateOrClosed(lobbyId, newState);
        return { status: 'ok' };
    }

    @SubscribeMessage('lock_lobby')
    handleLock(client: Socket, payload: LobbyIdPayload) {
        const { lobbyId } = payload;
        const lobby = this.getLobbyOrError(lobbyId);
        if ('status' in lobby) return lobby;
        const caller = this.getOrganizerOrError(lobby, client.id);
        if ('status' in caller) return caller;
        const updatedLobbyState = this.lobbyService.lockLobby(lobbyId);
        if (updatedLobbyState) this.server.to(lobbyId).emit(LOBBY_EVENTS.state, updatedLobbyState);
        return { status: 'ok' };
    }

    @SubscribeMessage('unlock_lobby')
    handleUnlock(client: Socket, payload: LobbyIdPayload) {
        const { lobbyId } = payload;
        const lobby = this.getLobbyOrError(lobbyId);
        if ('status' in lobby) return lobby;
        const caller = this.getOrganizerOrError(lobby, client.id);
        if ('status' in caller) return caller;
        const updatedLobbyState = this.lobbyService.unlockLobby(lobbyId);
        if (updatedLobbyState) this.server.to(lobbyId).emit(LOBBY_EVENTS.state, updatedLobbyState);
        return { status: 'ok' };
    }

    @SubscribeMessage('start_game')
    handleStart(client: Socket, payload: LobbyIdPayload) {
        const { lobbyId } = payload;
        const lobby = this.getLobbyOrError(lobbyId);
        if ('status' in lobby) return lobby;
        const caller = this.getOrganizerOrError(lobby, client.id);
        if ('status' in caller) return caller;
        if (!this.lobbyService.canStart(lobbyId)) return { status: 'error', message: LOBBY_ERRORS.notEnoughPlayers };
        this.server.to(lobbyId).emit(LOBBY_EVENTS.startGame, { lobbyId });
        return { status: 'ok' };
    }

    @SubscribeMessage('add_virtual_player')
    handleAddVirtualPlayer(client: Socket, payload: LobbyIdPayload) {
        const { lobbyId } = payload;
        const lobby = this.getLobbyOrError(lobbyId);
        if ('status' in lobby) return lobby;
        const caller = this.getOrganizerOrError(lobby, client.id);
        if ('status' in caller) return caller;

        const previousCount = lobby.players.length;
        const updatedLobby = this.lobbyService.addVirtualPlayer(lobbyId);
        if (!updatedLobby) {
            return { status: 'error', message: LOBBY_ERRORS.virtualPlayerFailed };
        }

        const createdVirtualPlayer = updatedLobby.players[previousCount];
        this.server.to(lobbyId).emit(LOBBY_EVENTS.state, updatedLobby);
        if (createdVirtualPlayer) {
            this.emitSystemChat(lobbyId, `${createdVirtualPlayer.name} (virtual) joined the room`);
        }
        return { status: 'ok', lobby: updatedLobby };
    }

    private extractJoinableGameId(lobbyId: string): string | null {
        if (!lobbyId.startsWith(ROOM_PREFIX)) {
            return null;
        }
        return lobbyId.slice(ROOM_PREFIX.length);
    }

    private async rebindJoinableGameSocket(lobbyId: string, previousSocketId: string | undefined, nextSocketId: string): Promise<void> {
        const joinableGameId = this.extractJoinableGameId(lobbyId);
        if (!joinableGameId || !previousSocketId || previousSocketId === nextSocketId) {
            return;
        }

        await this.joinableGameService.transferSocketSelections(joinableGameId, previousSocketId, nextSocketId);
    }

    private async safeDeleteJoinableGameByRoomId(roomId: string): Promise<void> {
        try {
            await this.joinableGameService.deleteJoinableGameByRoomId(roomId);
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        } catch (error: unknown) {
            this.logger.warn(`Failed to delete joinable game for room "${roomId}" during lobby cleanup: ${formatError(error)}`);
        }
    }

    private async safeLeaveJoinableGame(joinableGameId: string, socketId: string): Promise<void> {
        try {
            await this.joinableGameService.leaveJoinableGame(joinableGameId, socketId);
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        } catch (error: unknown) {
            this.logger.warn(
                `Failed to remove socket "${socketId}" from joinable game "${joinableGameId}" during lobby cleanup: ${formatError(error)}`,
            );
        }
    }

    private maxLobbyReachedError() {
        return { status: 'error', message: `Maximum active lobbies reached (${MAX_ACTIVE_LOBBIES})` };
    }

    private getLobbyOrError(lobbyId: string) {
        const lobby = this.lobbyService.getLobby(lobbyId);
        if (!lobby) {
            return { status: 'error', message: LOBBY_ERRORS.notFound };
        }
        return lobby;
    }

    private getOrganizerOrError(lobby: LobbyPlayersContainer, socketId: string) {
        const caller = lobby.players.find((player) => player.socketId === socketId);
        if (!caller?.isOrganizer) {
            return { status: 'error', message: LOBBY_ERRORS.notOrganizer };
        }
        return caller;
    }

    private emitLobbyStateOrClosed(lobbyId: string, lobbyState: ReturnType<LobbyService['leaveLobby']>) {
        if (lobbyState) {
            this.server.to(lobbyId).emit(LOBBY_EVENTS.state, lobbyState);
            return;
        }

        this.server.to(lobbyId).emit(LOBBY_EVENTS.closed, { lobbyId });
    }

    private emitSystemChat(lobbyId: string, message: string) {
        this.server.to(lobbyId).emit(LOBBY_EVENTS.chat, {
            userId: SYSTEM_SENDER_ID,
            name: SYSTEM_SENDER_NAME,
            message,
            at: new Date().toISOString(),
            lobbyId,
        });
    }
}
