import { GAME_ENDED_REDIRECT_DELAY_MS, TICK_INTERVAL_MS } from '@app/constants/game.constants';
import { GameSessionService } from '@app/session/game-session.service';
import { GameMode, PartySnapshot, SessionState, TurnPhase } from '@common/party';
import { Logger } from '@nestjs/common';
import {
    ConnectedSocket,
    MessageBody,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { GameEvents } from './game.gateway.events';
import { buildEndGamePlayerSummaries, buildEndGameStatistics, buildRealtimeStateSignature, getEndGameReason } from './game.gateway.helpers';
import { GameGatewaySessionApi } from './game.gateway.session-api';
import {
    canRequesterEndTurn,
    clearPartySocketRegistrations,
    clearPlayerSocketRegistrations,
    getGatewayErrorMessage,
    isRegisteredRequester,
    registerSocketSession,
    stopEndTimer,
    stopTicker,
} from './game.gateway.socket.utils';
import {
    ChooseBuffOptionPayload,
    ChooseCombatPosturePayload,
    CompleteCombatRoundAnimationPayload,
    CreateSessionPayload,
    EndTurnPayload,
    ExecuteAttackPayload,
    ExecuteBuffPayload,
    JoinSessionPayload,
    LeaveSessionPayload,
    MovePlayerPayload,
    PartyIdPayload,
    RequestFlagTransferPayload,
    RequestInspectPayload,
    RequestReverseDoorPayload,
    RespondToFlagTransferPayload,
    SetInteractionAvailabilityPayload,
    SetPlayerActivePayload,
    SocketSessionRegistration,
    ToggleDebugModePayload,
} from './game.gateway.types';

const SESSION_CREATION_ERROR = 'Unable to create session';
const MILLISECONDS_PER_SECOND = 1000;

@WebSocketGateway({ cors: true })
export class GameGateway implements OnGatewayDisconnect {
    @WebSocketServer() private readonly server: Server;

    private readonly logger: Logger;
    private readonly sessionApi: GameGatewaySessionApi;
    private readonly sessionTickers: Map<string, ReturnType<typeof setInterval>>;
    private readonly sessionEndTimers: Map<string, ReturnType<typeof setTimeout>>;
    private readonly sessionStartedAtMs: Map<string, number>;
    private readonly sessionTurnCounts: Map<string, number>;
    private readonly sessionPreviousTurnIndex: Map<string, number>;
    private readonly socketSessions: Map<string, SocketSessionRegistration>;

    constructor(private readonly sessions: GameSessionService) {
        this.logger = new Logger(GameGateway.name);
        this.sessionApi = this.sessions as unknown as GameGatewaySessionApi;
        this.sessionTickers = new Map<string, ReturnType<typeof setInterval>>();
        this.sessionEndTimers = new Map<string, ReturnType<typeof setTimeout>>();
        this.sessionStartedAtMs = new Map<string, number>();
        this.sessionTurnCounts = new Map<string, number>();
        this.sessionPreviousTurnIndex = new Map<string, number>();
        this.socketSessions = new Map<string, SocketSessionRegistration>();
    }

    handleDisconnect(socket: Socket): void {
        const registration = this.socketSessions.get(socket.id);
        if (!registration) return;

        this.socketSessions.delete(socket.id);
        const snapshot = this.sessions.leaveSession(registration.partyId, registration.playerId);
        if (!snapshot) {
            this.closeSession(registration.partyId);
            return;
        }

        this.server.to(registration.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(registration.partyId, snapshot);
    }

    @SubscribeMessage(GameEvents.CreateSession)
    createSession(@ConnectedSocket() socket: Socket, @MessageBody() payload: CreateSessionPayload) {
        socket.join(payload.partyId);

        try {
            const snapshot = this.sessionApi.createSession(payload);
            registerSocketSession(this.socketSessions, socket.id, payload.partyId, payload.host.attributes.id);
            for (const virtualPlayer of payload.virtualPlayers ?? []) {
                this.sessionApi.joinSession(payload.partyId, virtualPlayer);
            }
            const currentSnapshot = this.sessionApi.getSnapshot(payload.partyId) ?? snapshot;
            this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, currentSnapshot);
            return currentSnapshot;
        } catch (error) {
            socket.leave(payload.partyId);
            return { error: getGatewayErrorMessage(error, this.logger, SESSION_CREATION_ERROR) };
        }
    }

    @SubscribeMessage(GameEvents.JoinSession)
    joinSession(@ConnectedSocket() socket: Socket, @MessageBody() payload: JoinSessionPayload) {
        socket.join(payload.partyId);
        const snapshot = this.sessionApi.joinSession(payload.partyId, payload.player);
        if (!snapshot) return { error: 'Session not found' };

        registerSocketSession(this.socketSessions, socket.id, payload.partyId, payload.player.attributes.id);
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.ExecuteBuff)
    executeBuff(@MessageBody() payload: ExecuteBuffPayload) {
        const snapshot = this.sessionApi.executeBuff(payload.partyId, payload.playerId, payload.sanctuaryPos);
        if (!snapshot) return { error: 'Buff rejected by game rules' };
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.ChooseBuffOption)
    chooseBuffOption(@MessageBody() payload: ChooseBuffOptionPayload) {
        const snapshot = this.sessionApi.chooseBuffOption(payload.partyId, payload.playerId, payload.option);
        if (!snapshot) return { error: 'Buff option rejected by game rules' };
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.ExecuteAttack)
    executeAttack(@MessageBody() payload: ExecuteAttackPayload) {
        const snapshot = this.sessionApi.executeAttack(payload.partyId, payload.attackerId, payload.targetId);
        if (!snapshot) return { error: 'Attack rejected by game rules' };

        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.ChooseCombatPosture)
    chooseCombatPosture(@MessageBody() payload: ChooseCombatPosturePayload) {
        const snapshot = this.sessionApi.chooseCombatPosture(payload.partyId, payload.playerId, payload.posture);
        if (!snapshot) return { error: 'Combat posture rejected by game rules' };

        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.CompleteCombatRoundAnimation)
    completeCombatRoundAnimation(@MessageBody() payload: CompleteCombatRoundAnimationPayload) {
        const snapshot = this.sessionApi.completeCombatRoundAnimation(payload.partyId, payload.playerId, payload.round);
        if (!snapshot) return { error: 'Combat animation completion rejected by game rules' };
        return snapshot;
    }

    @SubscribeMessage(GameEvents.ToggleDebugMode)
    toggleDebugMode(@ConnectedSocket() socket: Socket, @MessageBody() payload: ToggleDebugModePayload) {
        if (isRegisteredRequester(this.socketSessions, socket, payload.partyId, payload.playerId)) {
            const snapshot = this.sessionApi.toggleDebugMode(payload.partyId, payload.playerId);
            if (!snapshot) return { error: 'Debug mode cannot be toggled' };

            this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
            return snapshot;
        }

        return { error: 'Unauthorized debug toggle request' };
    }

    @SubscribeMessage(GameEvents.SetPlayerActive)
    setPlayerActive(@MessageBody() payload: SetPlayerActivePayload) {
        const snapshot = this.sessionApi.setPlayerActive(payload.partyId, payload.playerId, payload.active);
        if (!snapshot) return { error: 'Session or player not found' };

        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.EndTurn)
    endTurn(@ConnectedSocket() socket: Socket, @MessageBody() payload: EndTurnPayload) {
        if (!payload.playerId) return { error: 'Missing playerId' };
        if (canRequesterEndTurn(this.socketSessions, this.sessions, socket, payload.partyId, payload.playerId)) {
            const snapshot = this.sessionApi.requestEndTurn(payload.partyId, payload.playerId);
            if (!snapshot) return { error: 'Session not found or turn cannot be ended' };

            this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
            this.handleFinishedSession(payload.partyId, snapshot);
            return snapshot;
        }

        return { error: 'Turn cannot be ended by this player' };
    }

    @SubscribeMessage(GameEvents.RequestReverseDoor)
    reverseDoor(@MessageBody() payload: RequestReverseDoorPayload) {
        const snapshot = this.sessionApi.reverseDoor(payload.partyId, payload.playerId, payload.cellPos);
        if (!snapshot) return { error: 'Cannot reverse door' };
        this.emitPendingTileUpdates(payload.partyId);
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.SetInteractionAvailability)
    setInteractionAvailability(@MessageBody() payload: SetInteractionAvailabilityPayload) {
        const snapshot = this.sessions.setInteractionAvailability(payload.partyId, payload.playerId, payload.canMove, payload.canAct);
        if (!snapshot) return { error: 'Session not found or interaction state rejected' };

        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.LeaveSession)
    leaveSession(@ConnectedSocket() socket: Socket, @MessageBody() payload: LeaveSessionPayload) {
        socket.leave(payload.partyId);
        return this.leaveSessionExternally(payload.partyId, payload.playerId) ?? { ok: true };
    }

    leaveSessionExternally(partyId: string, playerId: string) {
        clearPlayerSocketRegistrations(this.socketSessions, partyId, playerId);
        const snapshot = this.sessions.leaveSession(partyId, playerId);
        if (!snapshot) {
            this.closeSession(partyId);
            return undefined;
        }

        this.server.to(partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.GetSnapshot)
    getSnapshot(@MessageBody() payload: PartyIdPayload) {
        return { snapshot: this.sessionApi.getSnapshot(payload.partyId) ?? null };
    }

    @SubscribeMessage(GameEvents.StartSession)
    startSession(@MessageBody() payload: PartyIdPayload) {
        const snapshot = this.sessions.startSession(payload.partyId);
        if (!snapshot) return { error: 'Session not found or cannot be started' };

        this.sessionStartedAtMs.set(payload.partyId, Date.now());
        this.sessionTurnCounts.set(payload.partyId, 1);
        this.sessionPreviousTurnIndex.set(payload.partyId, snapshot.turn.currentIndex);
        this.startTicker(payload.partyId);
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.RequestInspect)
    requestInspect(@ConnectedSocket() socket: Socket, @MessageBody() payload: RequestInspectPayload) {
        const result = this.sessionApi.inspectAt(payload.partyId, payload.row, payload.col);
        if (!result) return { error: 'Session not found or inspect failed' };

        socket.emit(GameEvents.InspectResult, result);
        return result;
    }

    @SubscribeMessage(GameEvents.MovePlayer)
    movePlayer(@ConnectedSocket() socket: Socket, @MessageBody() payload: MovePlayerPayload) {
        if (isRegisteredRequester(this.socketSessions, socket, payload.partyId, payload.player)) {
            const snapshot = this.sessionApi.movePlayer(payload.partyId, payload.player, payload.newPosition, payload.isTeleporting);
            if (!snapshot) return { error: 'Session not found or invalid move' };

            this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
            this.handleFinishedSession(payload.partyId, snapshot);
            return snapshot;
        }

        return { error: 'Unauthorized move request' };
    }

    @SubscribeMessage(GameEvents.RequestFlagTransfer)
    requestFlagTransfer(@ConnectedSocket() socket: Socket, @MessageBody() payload: RequestFlagTransferPayload) {
        if (isRegisteredRequester(this.socketSessions, socket, payload.partyId, payload.requesterId)) {
            const snapshot = this.sessionApi.requestFlagTransfer(payload.partyId, payload.requesterId, payload.targetId);
            if (!snapshot) return { error: 'Flag transfer request rejected by game rules' };

            this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
            return snapshot;
        }

        return { error: 'Unauthorized flag transfer request' };
    }

    @SubscribeMessage(GameEvents.RespondToFlagTransfer)
    respondToFlagTransfer(@ConnectedSocket() socket: Socket, @MessageBody() payload: RespondToFlagTransferPayload) {
        if (isRegisteredRequester(this.socketSessions, socket, payload.partyId, payload.playerId)) {
            const snapshot = this.sessionApi.respondToFlagTransfer(payload.partyId, payload.playerId, payload.accept);
            if (!snapshot) return { error: 'Flag transfer response rejected by game rules' };

            this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
            this.handleFinishedSession(payload.partyId, snapshot);
            return snapshot;
        }

        return { error: 'Unauthorized flag transfer response' };
    }

    private startTicker(partyId: string): void {
        if (this.sessionTickers.has(partyId)) {
            return;
        }

        const ticker = setInterval(() => {
            const previousRealtimeSignature = buildRealtimeStateSignature(this.sessionApi.getSnapshot(partyId));
            const snapshot = this.sessionApi.tickTurnState(partyId);
            if (!snapshot) {
                this.closeSession(partyId);
                return;
            }
            this.emitPendingTileUpdates(partyId);
            const nextRealtimeSignature = buildRealtimeStateSignature(snapshot);

            const previousTurnIndex = this.sessionPreviousTurnIndex.get(partyId) ?? 0;
            if (snapshot.turn.currentIndex !== previousTurnIndex) {
                const currentTurnCount = this.sessionTurnCounts.get(partyId) ?? 1;
                this.sessionTurnCounts.set(partyId, currentTurnCount + 1);
                this.sessionPreviousTurnIndex.set(partyId, snapshot.turn.currentIndex);
            }

            if (snapshot.state === SessionState.Finished || snapshot.turn.phase === TurnPhase.Ended) {
                stopTicker(this.sessionTickers, partyId);
                this.handleFinishedSession(partyId, snapshot);
                this.server.to(partyId).emit(GameEvents.SessionUpdated, snapshot);
                return;
            }

            if (snapshot.turn.phase === TurnPhase.Combat || previousRealtimeSignature !== nextRealtimeSignature) {
                this.server.to(partyId).emit(GameEvents.SessionUpdated, snapshot);
                return;
            }

            this.server.to(partyId).emit(GameEvents.TimerTick, snapshot.turn);
        }, TICK_INTERVAL_MS);

        this.sessionTickers.set(partyId, ticker);
    }

    private emitPendingTileUpdates(partyId: string): void {
        const pendingTileUpdates = this.sessionApi.drainPendingTileUpdates(partyId);
        for (const pos of pendingTileUpdates) {
            const tileId = this.sessionApi.getTileType(partyId, pos);
            if (tileId === undefined) continue;

            this.server.to(partyId).emit(GameEvents.TileUpdated, { partyId, pos, tileId });
        }
    }

    private handleFinishedSession(partyId: string, snapshot: PartySnapshot): void {
        if (snapshot.state !== SessionState.Finished || this.sessionEndTimers.has(partyId)) return;

        const winner = snapshot.endedWithoutWinner ? undefined : this.sessionApi.getWinner(partyId);
        const reason = getEndGameReason(snapshot, winner);
        const startedAtMs = this.sessionStartedAtMs.get(partyId);
        const gameDurationSeconds = startedAtMs
            ? Math.floor((Date.now() - startedAtMs) / MILLISECONDS_PER_SECOND)
            : 0;
        const totalTurns = this.sessionTurnCounts.get(partyId) ?? 0;
        const sessionMetrics = this.sessionApi.getEndGameSessionMetrics(partyId);

        this.server.to(partyId).emit(GameEvents.GameEnded, {
            cancelled: Boolean(snapshot.endedWithoutWinner),
            winnerId: winner?.attributes.id ?? null,
            reason,
            redirectInMs: GAME_ENDED_REDIRECT_DELAY_MS,
            winnerAvatar: winner?.attributes.avatar ?? null,
            winnerName: winner?.attributes.name ?? null,
            statistics: buildEndGameStatistics(snapshot, gameDurationSeconds, totalTurns, {
                doorsApplicable: sessionMetrics.doorsApplicable,
                doorsManipulatedPercentage: sessionMetrics.doorsManipulatedPercentage,
                flagHoldersApplicable: snapshot.mode === GameMode.Ctf && sessionMetrics.flagHoldersApplicable,
                flagHoldersCount: sessionMetrics.flagHoldersCount,
                sanctuariesApplicable: sessionMetrics.sanctuariesApplicable,
                sanctuariesUsedPercentage: sessionMetrics.sanctuariesUsedPercentage,
                tilesVisitedPercentage: sessionMetrics.tilesVisitedPercentage,
            }),
            playerSummaries: buildEndGamePlayerSummaries(snapshot),
        });

        const sessionEndTimer = setTimeout(() => {
            this.closeSession(partyId);
        }, GAME_ENDED_REDIRECT_DELAY_MS);
        this.sessionEndTimers.set(partyId, sessionEndTimer);
    }

    private closeSession(partyId: string): void {
        stopTicker(this.sessionTickers, partyId);
        stopEndTimer(this.sessionEndTimers, partyId);
        this.sessionStartedAtMs.delete(partyId);
        this.sessionTurnCounts.delete(partyId);
        this.sessionPreviousTurnIndex.delete(partyId);
        clearPartySocketRegistrations(this.socketSessions, partyId);
        this.sessionApi.closeSession(partyId);
        this.server.to(partyId).emit(GameEvents.SessionClosed);
    }

    private stopTicker(partyId: string): void {
        stopTicker(this.sessionTickers, partyId);
    }
}
