import { GameSessionService } from '@app/session/game-session.service';
import { Logger } from '@nestjs/common';
import { Socket } from 'socket.io';
import { SocketSessionRegistration } from './game.gateway.types';

export function stopTicker(sessionTickers: Map<string, ReturnType<typeof setInterval>>, partyId: string): void {
    const ticker = sessionTickers.get(partyId);
    if (!ticker) return;

    clearInterval(ticker);
    sessionTickers.delete(partyId);
}

export function stopEndTimer(sessionEndTimers: Map<string, ReturnType<typeof setTimeout>>, partyId: string): void {
    const sessionEndTimer = sessionEndTimers.get(partyId);
    if (!sessionEndTimer) return;

    clearTimeout(sessionEndTimer);
    sessionEndTimers.delete(partyId);
}

export function getGatewayErrorMessage(error: unknown, logger: Logger, fallback: string): string {
    if (error instanceof Error) {
        logger.warn(error.message);
        return error.message;
    }

    return fallback;
}

export function registerSocketSession(
    socketSessions: Map<string, SocketSessionRegistration>,
    socketId: string,
    partyId: string,
    playerId: string,
): void {
    socketSessions.set(socketId, { partyId, playerId });
}

export function clearPartySocketRegistrations(
    socketSessions: Map<string, SocketSessionRegistration>,
    partyId: string,
): void {
    for (const [socketId, registration] of socketSessions.entries()) {
        if (registration.partyId === partyId) {
            socketSessions.delete(socketId);
        }
    }
}

export function clearPlayerSocketRegistrations(
    socketSessions: Map<string, SocketSessionRegistration>,
    partyId: string,
    playerId: string,
): void {
    for (const [socketId, registration] of socketSessions.entries()) {
        if (registration.partyId === partyId && registration.playerId === playerId) {
            socketSessions.delete(socketId);
        }
    }
}

export function isRegisteredRequester(
    socketSessions: Map<string, SocketSessionRegistration>,
    socket: Socket,
    partyId: string,
    playerId: string,
): boolean {
    const registration = socketSessions.get(socket.id);
    return !!registration && registration.partyId === partyId && registration.playerId === playerId;
}

export function canRequesterEndTurn(
    socketSessions: Map<string, SocketSessionRegistration>,
    sessions: GameSessionService,
    socket: Socket,
    partyId: string,
    targetPlayerId: string,
): boolean {
    const registration = socketSessions.get(socket.id);
    if (!registration || registration.partyId !== partyId) {
        return false;
    }
    if (registration.playerId === targetPlayerId) {
        return true;
    }

    const snapshot = sessions.getSnapshot(partyId);
    if (!snapshot?.debugMode) {
        return false;
    }

    const requester = snapshot.players.find((player) => player.attributes.id === registration.playerId);
    if (!requester?.attributes.isOrganizer || requester.state.abandoned) return false;

    return snapshot.turn.order[snapshot.turn.currentIndex] === targetPlayerId;
}
