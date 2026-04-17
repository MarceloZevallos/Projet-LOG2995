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
import { LobbyJoinableGameSyncService } from '@app/gateways/lobby/lobby-joinable-game-sync.service';
import { LobbyService } from '@app/services/lobby/lobby.service';
import { LobbyPlayer } from '@app/services/lobby/lobby.types';
import { GameMode } from '@common/party';
import { Logger } from '@nestjs/common';
import {
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import {
    AddVirtualPlayerPayload,
    ChatPayload,
    JoinPayload,
    KickPayload,
    LobbyIdPayload,
    LobbyPlayersContainer,
    normalizeVirtualPlayerProfile,
} from './lobby.gateway.types';

@WebSocketGateway({ namespace: '/lobby', cors: true })
export class LobbyGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer() private server: Server;

    private readonly logger = new Logger(LobbyGateway.name);

    constructor(
        private readonly lobbyService: LobbyService,
        private readonly lobbyJoinableGameSync: LobbyJoinableGameSyncService,
    ) {}

    handleConnection(client: Socket): void {
        this.logger.log(`Client connected ${client.id}`);
    }

    async leaveLobbyExternally(lobbyId: string, userId: string): Promise<void> {
        const lobby = this.lobbyService.getLobby(lobbyId);
        const leavingPlayer = lobby?.players.find((currentPlayer) => currentPlayer.userId === userId);
        if (!leavingPlayer) return;

        if (leavingPlayer.isOrganizer) {
            await this.cancelLobby(lobbyId, leavingPlayer.name);
            return;
        }

        const updatedLobbyState = this.lobbyService.leaveLobby(lobbyId, leavingPlayer.socketId);
        this.server.to(lobbyId).emit(LOBBY_EVENTS.playerRemoved, {
            userId: leavingPlayer.userId,
            name: leavingPlayer.name,
            reason: LOBBY_REASONS.disconnected,
        });
        this.emitLobbyStateOrClosed(lobbyId, updatedLobbyState);

        if (await this.lobbyJoinableGameSync.leaveJoinableGameForLobby(lobbyId, leavingPlayer.socketId)) {
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }
    }

    async handleDisconnect(client: Socket): Promise<void> {
        this.logger.log(`Client disconnected ${client.id}`);
        for (const [lobbyId, lobby] of this.lobbyService.entries()) {
            const player = lobby.players.find((currentPlayer) => currentPlayer.socketId === client.id);
            if (!player) continue;

            if (player.isOrganizer) {
                await this.cancelLobby(lobbyId, player.name);
            } else {
                const newState = this.lobbyService.leaveLobby(lobbyId, client.id);
                this.server.to(lobbyId).emit(LOBBY_EVENTS.playerRemoved, {
                    userId: player.userId,
                    name: player.name,
                    reason: LOBBY_REASONS.disconnected,
                });
                this.emitLobbyStateOrClosed(lobbyId, newState);

                if (await this.lobbyJoinableGameSync.leaveJoinableGameForLobby(lobbyId, client.id)) {
                    this.server.emit(JoinEvents.JoinableGamesUpdated);
                }
            }
            break;
        }
    }

    @SubscribeMessage('create_lobby')
    async handleCreate(client: Socket, payload: JoinPayload) {
        const { lobbyId, userId, name, avatar, maxPlayers, gameId, gameMode, joinSocketId } = payload;
        if (!this.lobbyService.canCreateLobby()) {
            return this.maxLobbyReachedError();
        }

        const assignedLobbyId = this.lobbyService.allocateLobbyId(lobbyId);
        if (!assignedLobbyId) {
            return this.maxLobbyReachedError();
        }

        const player: LobbyPlayer = { socketId: client.id, userId, name, avatar };
        const resolvedMaxPlayers = await this.lobbyJoinableGameSync.resolveLobbyMaxPlayers(
            assignedLobbyId,
            maxPlayers ?? DEFAULT_MAX_PLAYERS,
        );
        const lobby = this.lobbyService.createLobby(
            assignedLobbyId,
            player,
            resolvedMaxPlayers,
            gameId,
            gameMode ?? GameMode.Classic,
        );

        const joinableGameUpdated = await this.lobbyJoinableGameSync.rebindJoinableGameSocket(assignedLobbyId, joinSocketId, client.id);
        if (joinableGameUpdated || this.lobbyJoinableGameSync.isRoomBackedLobby(assignedLobbyId)) {
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }

        client.join(assignedLobbyId);
        this.server.to(assignedLobbyId).emit(LOBBY_EVENTS.state, lobby);;
        return { status: 'ok', lobby };
    }

    @SubscribeMessage('join_lobby')
    async handleJoin(client: Socket, payload: JoinPayload) {
        const { lobbyId, userId, name, avatar, joinSocketId } = payload;
        const player: LobbyPlayer = { socketId: client.id, userId, name, avatar };
        const lobby = this.getLobbyOrError(lobbyId);
        if ('status' in lobby) return lobby;

        const existingPlayer = lobby.players.find((currentPlayer) => currentPlayer.userId === userId);
        if (lobby.locked && !existingPlayer) {
            return { status: 'error', message: LOBBY_ERRORS.locked };
        }

        const updatedLobbyState = this.lobbyService.joinLobby(lobbyId, player);
        if (!updatedLobbyState) {
            return { status: 'error', message: LOBBY_ERRORS.joinFailed };
        }

        if (await this.lobbyJoinableGameSync.rebindJoinableGameSocket(lobbyId, joinSocketId, client.id)) {
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }

        client.join(lobbyId);
        this.server.to(lobbyId).emit(LOBBY_EVENTS.state, updatedLobbyState);
        this.notifyJoinableGamesUpdatedIfRelevant(lobbyId);
        return { status: 'ok', lobby: updatedLobbyState };
    }

    @SubscribeMessage('leave_lobby')
    async handleLeave(client: Socket, payload: LobbyIdPayload) {
        const { lobbyId } = payload;
        const lobby = this.lobbyService.getLobby(lobbyId);
        const leavingPlayer = lobby?.players.find((currentPlayer) => currentPlayer.socketId === client.id);

        if (leavingPlayer?.isOrganizer) {
            client.leave(lobbyId);
            await this.cancelLobby(lobbyId, leavingPlayer.name);
            return { status: 'ok' };
        }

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

        if (await this.lobbyJoinableGameSync.leaveJoinableGameForLobby(lobbyId, client.id)) {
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

        const chatPayload = {
            userId: player.userId,
            name: player.name ?? player.userId,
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
        if (await this.lobbyJoinableGameSync.leaveJoinableGameForLobby(lobbyId, kicked.socketId)) {
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }

        this.server.to(kicked.socketId).emit(LOBBY_EVENTS.kicked, { reason: LOBBY_REASONS.kickedByOrganizer });
        this.server.to(lobbyId).emit(LOBBY_EVENTS.playerRemoved, {
            userId: kicked.userId,
            name: kicked.name,
            reason: LOBBY_REASONS.kickedByOrganizer,
            by: caller.userId,
        });
        this.emitLobbyStateOrClosed(lobbyId, newState);
        return { status: 'ok' };
    }

    @SubscribeMessage('lock_lobby')
    handleLock(client: Socket, payload: LobbyIdPayload) {
        return this.handleLobbyLockChange(client, payload.lobbyId, true);
    }

    @SubscribeMessage('unlock_lobby')
    handleUnlock(client: Socket, payload: LobbyIdPayload) {
        return this.handleLobbyLockChange(client, payload.lobbyId, false);
    }

    private handleLobbyLockChange(client: Socket, lobbyId: string, shouldLock: boolean) {
        const lobby = this.getLobbyOrError(lobbyId);
        if ('status' in lobby) return lobby;

        const caller = this.getOrganizerOrError(lobby, client.id);
        if ('status' in caller) return caller;

        const updatedLobbyState = shouldLock ? this.lobbyService.lockLobby(lobbyId) : this.lobbyService.unlockLobby(lobbyId);
        if (updatedLobbyState) {
            this.server.to(lobbyId).emit(LOBBY_EVENTS.state, updatedLobbyState);
            this.notifyJoinableGamesUpdatedIfRelevant(lobbyId);
        }
        return { status: 'ok' };
    }

    @SubscribeMessage('start_game')
    async handleStart(client: Socket, payload: LobbyIdPayload) {
        const lobby = this.getLobbyOrError(payload.lobbyId);
        if ('status' in lobby) return lobby;

        const caller = this.getOrganizerOrError(lobby, client.id);
        if ('status' in caller) return caller;

        if (!this.lobbyService.canStart(payload.lobbyId)) {
            return { status: 'error', message: LOBBY_ERRORS.notEnoughPlayers };
        }

        this.server.to(payload.lobbyId).emit(LOBBY_EVENTS.startGame, { lobbyId: payload.lobbyId });
        if (await this.lobbyJoinableGameSync.deleteJoinableGameByRoomId(payload.lobbyId)) {
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }
        return { status: 'ok' };
    }

    @SubscribeMessage('add_virtual_player')
    handleAddVirtualPlayer(client: Socket, payload: AddVirtualPlayerPayload) {
        const lobby = this.getLobbyOrError(payload.lobbyId);
        if ('status' in lobby) return lobby;

        const caller = this.getOrganizerOrError(lobby, client.id);
        if ('status' in caller) return caller;

        const previousCount = lobby.players.length;
        const profile = normalizeVirtualPlayerProfile(payload.profile);
        const updatedLobby = this.lobbyService.addVirtualPlayer(payload.lobbyId, profile);
        if (!updatedLobby) {
            return { status: 'error', message: LOBBY_ERRORS.virtualPlayerFailed };
        }

        const createdVirtualPlayer = updatedLobby.players[previousCount];
        this.server.to(payload.lobbyId).emit(LOBBY_EVENTS.state, updatedLobby);
        if (createdVirtualPlayer) {
            this.server.to(payload.lobbyId).emit(LOBBY_EVENTS.playerAdded, {
                userId: createdVirtualPlayer.userId,
                name: createdVirtualPlayer.name,
                virtualProfile: createdVirtualPlayer.virtualProfile,
            });
        }
        this.notifyJoinableGamesUpdatedIfRelevant(payload.lobbyId);
        return { status: 'ok', lobby: updatedLobby };
    }

    private notifyJoinableGamesUpdatedIfRelevant(lobbyId: string): void {
        if (this.lobbyJoinableGameSync.isRoomBackedLobby(lobbyId)) {
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }
    }

    private maxLobbyReachedError() {
        return { status: 'error', message: `Nombre maximal de salles actives atteint (${MAX_ACTIVE_LOBBIES}).` };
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

    private emitLobbyStateOrClosed(lobbyId: string, lobbyState: ReturnType<LobbyService['leaveLobby']>): void {
        if (lobbyState) {
            this.server.to(lobbyId).emit(LOBBY_EVENTS.state, lobbyState);
            return;
        }
        this.server.to(lobbyId).emit(LOBBY_EVENTS.closed, { lobbyId });
    }

    private emitSystemChat(lobbyId: string, message: string): void {
        this.server.to(lobbyId).emit(LOBBY_EVENTS.chat, {
            userId: SYSTEM_SENDER_ID,
            name: SYSTEM_SENDER_NAME,
            message,
            at: new Date().toISOString(),
            lobbyId,
        });
    }

    private async cancelLobby(lobbyId: string, playerName: string): Promise<void> {
        this.lobbyService.closeLobby(lobbyId);
        this.server.to(lobbyId).emit(LOBBY_EVENTS.cancelled, {
            lobbyId,
            reason: LOBBY_REASONS.organizerDisconnected,
            message: `${playerName} a quitte la salle; la partie est annulee.`,
        });
        this.server.to(lobbyId).emit(LOBBY_EVENTS.closed, { lobbyId });
        if (await this.lobbyJoinableGameSync.deleteJoinableGameByRoomId(lobbyId)) {
            this.server.emit(JoinEvents.JoinableGamesUpdated);
        }
    }
}
