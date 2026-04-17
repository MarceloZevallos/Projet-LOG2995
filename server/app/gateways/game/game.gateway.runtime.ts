import { GAME_ENDED_REDIRECT_DELAY_MS, TICK_INTERVAL_MS } from '@app/constants/game.constants';
import { GameSessionService } from '@app/session/game-session.service';
import { EndGamePlayerSummary, PartyPlayer, PartySnapshot, SessionState, TurnPhase } from '@common/party';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { GameEvents } from './game.gateway.events';
import { SocketSessionRegistration } from './game.gateway.types';

interface GameGatewayRuntimeParams {
    logger: Logger;
    server: Server;
    sessionEndTimers: Map<string, ReturnType<typeof setTimeout>>;
    sessions: GameSessionService;
    sessionTickers: Map<string, ReturnType<typeof setInterval>>;
    socketSessions: Map<string, SocketSessionRegistration>;
}

const SESSION_CREATION_ERROR_MESSAGE = 'Unable to create session';

export class GameGatewayRuntime {
    private readonly logger: Logger;
    private readonly server: Server;
    private readonly sessionEndTimers: Map<string, ReturnType<typeof setTimeout>>;
    private readonly sessions: GameSessionService;
    private readonly sessionTickers: Map<string, ReturnType<typeof setInterval>>;
    private readonly socketSessions: Map<string, SocketSessionRegistration>;

    constructor(params: GameGatewayRuntimeParams) {
        this.logger = params.logger;
        this.server = params.server;
        this.sessionEndTimers = params.sessionEndTimers;
        this.sessions = params.sessions;
        this.sessionTickers = params.sessionTickers;
        this.socketSessions = params.socketSessions;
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

    leaveSessionExternally(partyId: string, playerId: string): PartySnapshot | undefined {
        this.clearPlayerSocketRegistrations(partyId, playerId);
        const snapshot = this.sessions.leaveSession(partyId, playerId);
        if (!snapshot) {
            this.closeSession(partyId);
            return undefined;
        }

        this.server.to(partyId).emit(GameEvents.SessionUpdated, snapshot);
        this.handleFinishedSession(partyId, snapshot);
        return snapshot;
    }

    startTicker(partyId: string): void {
        if (this.sessionTickers.has(partyId)) {
            return;
        }

        const ticker = setInterval(() => {
            const previousRealtimeSignature = this.buildRealtimeStateSignature(this.sessions.getSnapshot(partyId));
            const snapshot = this.sessions.tickTurnState(partyId);
            if (!snapshot) {
                this.closeSession(partyId);
                return;
            }
            const nextRealtimeSignature = this.buildRealtimeStateSignature(snapshot);

            if (snapshot.state === SessionState.Finished || snapshot.turn.phase === TurnPhase.Ended) {
                this.stopTicker(partyId);
                this.handleFinishedSession(partyId, snapshot);
                this.server.to(partyId).emit(GameEvents.SessionUpdated, snapshot);
            } else if (snapshot.turn.phase === TurnPhase.Combat || previousRealtimeSignature !== nextRealtimeSignature) {
                this.server.to(partyId).emit(GameEvents.SessionUpdated, snapshot);
            } else {
                this.server.to(partyId).emit(GameEvents.TimerTick, snapshot.turn);
            }
        }, TICK_INTERVAL_MS);

        this.sessionTickers.set(partyId, ticker);
    }

    getErrorMessage(error: unknown): string {
        return error instanceof Error ? error.message : SESSION_CREATION_ERROR_MESSAGE;
    }

    registerSocketSession(socketId: string, partyId: string, playerId: string): void {
        this.socketSessions.set(socketId, { partyId, playerId });
    }

    isRegisteredRequester(socket: Socket, partyId: string, playerId: string): boolean {
        const registration = this.socketSessions.get(socket.id);
        return !!registration && registration.partyId === partyId && registration.playerId === playerId;
    }

    canRequesterEndTurn(socket: Socket, partyId: string, targetPlayerId: string): boolean {
        const registration = this.socketSessions.get(socket.id);
        if (!registration || registration.partyId !== partyId) {
            return false;
        }

        if (registration.playerId === targetPlayerId) {
            return true;
        }

        const snapshot = this.sessions.getSnapshot(partyId);
        if (!snapshot?.debugMode) {
            return false;
        }

        const requester = snapshot.players.find((player) => player.attributes.id === registration.playerId);
        if (!requester?.attributes.isOrganizer || requester.state.abandoned) {
            return false;
        }

        return snapshot.turn.order[snapshot.turn.currentIndex] === targetPlayerId;
    }

    private buildRealtimeStateSignature(snapshot: PartySnapshot | undefined): string {
        if (!snapshot) {
            return 'missing';
        }

        return JSON.stringify({
            state: snapshot.state,
            debugMode: snapshot.debugMode,
            endedWithoutWinner: snapshot.endedWithoutWinner ?? false,
            turn: {
                phase: snapshot.turn.phase,
                currentIndex: snapshot.turn.currentIndex,
            },
            combat: snapshot.combat
                ? {
                    p1Id: snapshot.combat.p1Id,
                    p2Id: snapshot.combat.p2Id,
                    initiatorId: snapshot.combat.initiatorId,
                    combatTurn: snapshot.combat.combatTurn,
                    posture: snapshot.combat.posture,
                    choices: snapshot.combat.choices,
                    lastRound: snapshot.combat.lastRound?.round ?? null,
                    result: snapshot.combat.result ?? null,
                }
                : null,
            players: snapshot.players.map((player) => ({
                id: player.attributes.id,
                position: player.state.position,
                health: player.state.health,
                movementLeft: player.state.movementLeft,
                actionLeft: player.state.actionLeft,
                victories: player.state.victories,
                active: player.state.active,
                abandoned: player.state.abandoned ?? false,
            })),
        });
    }

    handleFinishedSession(partyId: string, snapshot: PartySnapshot): void {
        if (snapshot.state !== SessionState.Finished || this.sessionEndTimers.has(partyId)) return;

        const winner = snapshot.endedWithoutWinner ? undefined : this.sessions.getWinner(partyId);
        const reason = this.getEndGameReason(snapshot, winner);

        this.server.to(partyId).emit(GameEvents.GameEnded, {
            winnerId: winner?.attributes.id ?? null,
            reason,
            redirectInMs: GAME_ENDED_REDIRECT_DELAY_MS,
            winnerAvatar: winner?.attributes.avatar ?? null,
            winnerName: winner?.attributes.name ?? null,
            playerSummaries: this.buildEndGamePlayerSummaries(snapshot),
        });

        const sessionEndTimer = setTimeout(() => {
            this.closeSession(partyId);
        }, GAME_ENDED_REDIRECT_DELAY_MS);
        this.sessionEndTimers.set(partyId, sessionEndTimer);
    }

    private closeSession(partyId: string): void {
        this.stopTicker(partyId);
        this.stopEndTimer(partyId);
        this.clearPartySocketRegistrations(partyId);
        this.sessions.closeSession(partyId);
        this.server.to(partyId).emit(GameEvents.SessionClosed);
    }

    stopTicker(partyId: string): void {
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

    private clearPartySocketRegistrations(partyId: string): void {
        for (const [socketId, registration] of this.socketSessions.entries()) {
            if (registration.partyId === partyId) {
                this.socketSessions.delete(socketId);
            }
        }
    }

    private clearPlayerSocketRegistrations(partyId: string, playerId: string): void {
        for (const [socketId, registration] of this.socketSessions.entries()) {
            if (registration.partyId === partyId && registration.playerId === playerId) {
                this.socketSessions.delete(socketId);
            }
        }
    }

    private buildEndGamePlayerSummaries(snapshot: PartySnapshot): EndGamePlayerSummary[] {
        return [...snapshot.players]
            .map((player) => ({
                avatar: player.attributes.avatar,
                defeats: player.state.defeats ?? 0,
                id: player.attributes.id,
                name: player.attributes.name,
                totalHealthDealt: player.state.totalHealthDealt ?? 0,
                totalHealthLost: player.state.totalHealthLost ?? 0,
                victories: player.state.victories,
                visitedTilesPercentage: player.state.visitedTilesPercentage ?? 0,
            }))
            .sort((left, right) => {
                const victoryDiff = right.victories - left.victories;
                if (victoryDiff !== 0) return victoryDiff;

                const damageDiff = right.totalHealthDealt - left.totalHealthDealt;
                if (damageDiff !== 0) return damageDiff;

                return left.name.localeCompare(right.name);
            });
    }

    private getEndGameReason(snapshot: PartySnapshot, winner: PartyPlayer | undefined): string {
        const organizerAbandoned = snapshot.players.some((player) => player.attributes.isOrganizer && player.state.abandoned);
        if (organizerAbandoned) {
            return "La partie est terminee car l'organisateur a quitte la partie.";
        }

        if (snapshot.endedWithoutWinner) {
            return 'La partie est terminee sans gagnant.';
        }

        if (winner) {
            return `${winner.attributes.name} gagne la partie avec ${winner.state.victories} victoires.`;
        }

        return 'La partie est terminee.';
    }
}
