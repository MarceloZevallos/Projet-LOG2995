import { GAME_ENDED_REDIRECT_DELAY_MS, TICK_INTERVAL_MS } from '@app/constants/game.constants';
import { GameSessionService } from '@app/session/game-session.service';
import { GridCoord } from '@common/game';
import { CombatPosture, PartyPlayer, PartySnapshot, PlayerId, SessionState, TurnPhase } from '@common/party';
import { Logger } from '@nestjs/common';
import {
    ConnectedSocket,
    MessageBody,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { GameEvents } from './game.gateway.events';

type PlayerInput = Omit<PartyPlayer, 'spawn' | 'position'>;

interface CreateSessionPayload {
    partyId: string;
    gameId: string;
    host: PlayerInput;
    spawnPoints: GridCoord[];
    grid: number[][];
}

interface JoinSessionPayload {
    partyId: string;
    player: PlayerInput;
}

interface ExecuteAttackPayload {
    partyId: string;
    attackerId: string;
    targetId: string;
}

interface ChooseCombatPosturePayload {
    partyId: string;
    playerId: string;
    posture: CombatPosture;
}

interface EndTurnPayload {
    partyId: string;
    playerId?: string;
}

interface SetInteractionAvailabilityPayload {
    partyId: string;
    playerId: string;
    canMove: boolean;
    canAct: boolean;
}

interface SetPlayerActivePayload {
    partyId: string;
    playerId: string;
    active: boolean;
}

interface LeaveSessionPayload {
    partyId: string;
    playerId: string;
}

interface RequestInspectPayload {
    partyId: string;
    row: number;
    col: number;
}

interface MovePlayerPayload {
    partyId: string;
    player: PlayerId;
    newPosition: GridCoord;
}

interface ToggleDebugModePayload {
    partyId: string;
    playerId: string;
}

interface PartyIdPayload {
    partyId: string;
}

@WebSocketGateway({ cors: true })
export class GameGateway {
    @WebSocketServer() private readonly server: Server;
    private readonly sessionTickers = new Map<string, ReturnType<typeof setInterval>>();
    private readonly sessionEndTimers = new Map<string, ReturnType<typeof setTimeout>>();

    constructor(private readonly sessions: GameSessionService, private logger: Logger) {}

    @SubscribeMessage(GameEvents.CreateSession)
    createSession(@ConnectedSocket() socket: Socket, @MessageBody() payload: CreateSessionPayload) {
        socket.join(payload.partyId);
        try {
            const snapshot = this.sessions.createSession(payload.partyId, payload.gameId, payload.host, payload.spawnPoints, payload.grid);
            this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
            return snapshot;
        } catch (error) {
            socket.leave(payload.partyId);
            return { error: this.getErrorMessage(error) };
        }
    }

    @SubscribeMessage(GameEvents.JoinSession)
    joinSession(@ConnectedSocket() socket: Socket, @MessageBody() payload: JoinSessionPayload) {
        socket.join(payload.partyId);
        const snapshot = this.sessions.joinSession(payload.partyId, payload.player);
        if (!snapshot) return { error: 'Session not found' };
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.ExecuteAttack)
    executeAttack(@MessageBody() payload: ExecuteAttackPayload) {
        const snapshot = this.sessions.executeAttack(payload.partyId, payload.attackerId, payload.targetId);
        if (!snapshot) return { error: 'Attack rejected by game rules' };
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.ChooseCombatPosture)
    chooseCombatPosture(@MessageBody() payload: ChooseCombatPosturePayload) {
        const snapshot = this.sessions.chooseCombatPosture(payload.partyId, payload.playerId, payload.posture);
        if (!snapshot) return { error: 'Combat posture rejected by game rules' };
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.ToggleDebugMode)
    toggleDebugMode(@MessageBody() payload: ToggleDebugModePayload) {
        const snapshot = this.sessions.toggleDebugMode(payload.partyId, payload.playerId);
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.SetPlayerActive)
    setPlayerActive(@MessageBody() payload: SetPlayerActivePayload) {
        const snapshot = this.sessions.setPlayerActive(payload.partyId, payload.playerId, payload.active);
        if (!snapshot) return { error: 'Session or player not found' };
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.EndTurn)
    endTurn(@MessageBody() payload: EndTurnPayload) {
        const playerId = payload.playerId;
        if (!playerId) return { error: 'Missing playerId' };
        const snapshot = this.sessions.requestEndTurn(payload.partyId, playerId);
        if (!snapshot) return { error: 'Session not found or turn cannot be ended' };
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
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
        const snapshot = this.sessions.leaveSession(payload.partyId, payload.playerId);
        if (!snapshot) {
            this.closeSession(payload.partyId);
            return { ok: true };
        }
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(payload.partyId, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.GetSnapshot)
    getSnapshot(@MessageBody() payload: PartyIdPayload) {
        const snapshot = this.sessions.getSnapshot(payload.partyId) ?? null;
        return { snapshot };
    }

    @SubscribeMessage(GameEvents.StartSession)
    startSession(@MessageBody() payload: PartyIdPayload) {
        const snapshot = this.sessions.startSession(payload.partyId);
        if (!snapshot) return { error: 'Session not found or cannot be started' };
        this.startTicker(payload.partyId);
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    @SubscribeMessage(GameEvents.RequestInspect)
    requestInspect(@ConnectedSocket() socket: Socket, @MessageBody() payload: RequestInspectPayload) {
        const result = this.sessions.inspectAt(payload.partyId, payload.row, payload.col);
        if (!result) return { error: 'Session not found or inspect failed' };
        socket.emit(GameEvents.InspectResult, result);
        return result;
    }

    @SubscribeMessage(GameEvents.MovePlayer)
    movePlayer(@MessageBody() payload: MovePlayerPayload) {
        const snapshot = this.sessions.movePlayer(payload.partyId, payload.player, payload.newPosition, this.logger);
        if (!snapshot) return { error: 'Session not found or invalid move' };

        this.logger.log('Message recieved');
        this.server.to(payload.partyId).emit(GameEvents.SessionUpdated, snapshot);
        return snapshot;
    }

    private startTicker(partyId: string): void {
        if (this.sessionTickers.has(partyId)) {
            return;
        }

        const ticker = setInterval(() => {
            const snapshot = this.sessions.tickTurnState(partyId);
            if (!snapshot) {
                this.closeSession(partyId);
                return;
            }

            if (snapshot.state === SessionState.Finished || snapshot.turn.phase === TurnPhase.Ended) {
                this.stopTicker(partyId);
                this.handleFinishedSession(partyId, snapshot);
                this.server.to(partyId).emit(GameEvents.SessionUpdated, snapshot);
            } else if (snapshot.turn.phase === TurnPhase.Combat) {
                this.server.to(partyId).emit(GameEvents.SessionUpdated, snapshot);
            } else {
                this.server.to(partyId).emit(GameEvents.TimerTick, snapshot.turn);
            }
        }, TICK_INTERVAL_MS);

        this.sessionTickers.set(partyId, ticker);
    }

    private handleFinishedSession(partyId: string, snapshot: PartySnapshot): void {
        if (snapshot.state !== SessionState.Finished || this.sessionEndTimers.has(partyId)) return;

        const winner = snapshot.endedWithoutWinner ? undefined : this.sessions.getWinner(partyId);
        const winnerName = winner?.attributes?.name ?? 'Aucun joueur';
        const reason = snapshot.endedWithoutWinner
            ? 'La partie est terminee sans gagnant.'
            : winner
            ? `${winnerName} gagne la partie avec ${winner.state.victories} victoires.`
            : 'La partie est terminee.';

        this.server.to(partyId).emit(GameEvents.GameEnded, {
            winnerId: winner?.attributes.id ?? null,
            reason,
            redirectInMs: GAME_ENDED_REDIRECT_DELAY_MS,
        });

        const sessionEndTimer = setTimeout(() => {
            this.closeSession(partyId);
        }, GAME_ENDED_REDIRECT_DELAY_MS);
        this.sessionEndTimers.set(partyId, sessionEndTimer);
    }

    private closeSession(partyId: string): void {
        this.stopTicker(partyId);
        this.stopEndTimer(partyId);
        this.sessions.closeSession(partyId);
        this.server.to(partyId).emit(GameEvents.SessionClosed);
    }

    private stopTicker(partyId: string): void {
        const ticker = this.sessionTickers.get(partyId);
        if (!ticker) return;
        clearInterval(ticker);
        this.sessionTickers.delete(partyId);
    }

    private stopEndTimer(partyId: string): void {
        const sessionEndTimer = this.sessionEndTimers.get(partyId);
        if (!sessionEndTimer) return;
        clearTimeout(sessionEndTimer);
        this.sessionEndTimers.delete(partyId);
    }

    private getErrorMessage(error: unknown): string {
        return error instanceof Error ? error.message : 'Unable to create session';
    }
}
