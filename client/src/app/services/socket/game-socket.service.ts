import { Injectable } from '@angular/core';
import { GridCoord } from '@common/game';
import { CombatPosture, CombatState, InspectInfo, PartyId, PartyPlayer, PartySnapshot, PlayerId, TurnState } from '@common/party';
import { environment } from '@environments/environment';
import { map, Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';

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

interface EndTurnPayload {
    partyId: string;
    playerId: string;
}

export interface ExecuteAttackPayload {
    partyId: string;
    attackerId: string;
    targetId: string;
}

export interface ChooseCombatPosturePayload {
    partyId: PartyId;
    playerId: PlayerId;
    posture: CombatPosture;
}

interface LeaveSessionPayload {
    partyId: string;
    playerId: string;
}

interface SetInteractionAvailabilityPayload {
    partyId: string;
    playerId: string;
    canMove: boolean;
    canAct: boolean;
}

interface RequestInspectPayload {
    partyId: PartyId;
    row: number;
    col: number;
}

export interface GameEndedPayload {
    winnerId: string | null;
    reason: string;
    redirectInMs: number;
}

export interface MovePlayerPayload {
    partyId: PartyId;
    player: PlayerId;
    newPosition: GridCoord;
}

interface SnapshotResponse {
    snapshot: PartySnapshot | null;
}

const GAME_EVENTS = {
    createSession: 'createSession',
    joinSession: 'joinSession',
    startSession: 'startSession',
    timerTick: 'timerTick',
    executeAttack: 'executeAttack',
    chooseCombatPosture: 'chooseCombatPosture',
    endTurn: 'endTurn',
    setInteractionAvailability: 'setInteractionAvailability',
    leaveSession: 'leaveSession',
    getSnapshot: 'getSnapshot',
    requestInspect: 'requestInspect',
    sessionUpdated: 'sessionUpdated',
    sessionClosed: 'sessionClosed',
    inspectResult: 'inspectResult',
    gameEnded: 'gameEnded',
    movePlayer: 'movePlayer',
    toggleDebugMode: 'toggleDebugMode',

} as const;

@Injectable({
    providedIn: 'root',
})
export class GameSocketService {
    private readonly socket: Socket;

    constructor() {
        this.socket = io(environment.wsUrl, {
            transports: ['websocket'],
        });
    }

    onSessionUpdated(): Observable<PartySnapshot> {
        return new Observable((observer) => {
            this.socket.on(GAME_EVENTS.sessionUpdated, (snapshot: PartySnapshot) => observer.next(snapshot));
            return () => this.socket.off(GAME_EVENTS.sessionUpdated);
        });
    }

    onCombatUpdated(): Observable<CombatState | undefined> {
        return this.onSessionUpdated().pipe(map((snapshot) => snapshot.combat));
    }

    onSessionClosed(): Observable<void> {
        return new Observable((observer) => {
            this.socket.on(GAME_EVENTS.sessionClosed, () => observer.next());
            return () => this.socket.off(GAME_EVENTS.sessionClosed);
        });
    }

    onGameEnded(): Observable<GameEndedPayload> {
        return new Observable((observer) => {
            this.socket.on(GAME_EVENTS.gameEnded, (payload: GameEndedPayload) => observer.next(payload));
            return () => this.socket.off(GAME_EVENTS.gameEnded);
        });
    }

    onInspectResult(): Observable<InspectInfo> {
        return new Observable((observer) => {
            this.socket.on(GAME_EVENTS.inspectResult, (info: InspectInfo) => observer.next(info));
            return () => this.socket.off(GAME_EVENTS.inspectResult);
        });
    }

    onTimerTick(): Observable<TurnState> {
        return new Observable((observer) => {

            this.socket.on(GAME_EVENTS.timerTick, (turnState: TurnState) => observer.next(turnState));
            return () => this.socket.off(GAME_EVENTS.timerTick);
        });
    }

    createSession(payload: CreateSessionPayload): void {
        this.socket.emit(GAME_EVENTS.createSession, payload);
    }

    joinSession(payload: JoinSessionPayload): void {
        this.socket.emit(GAME_EVENTS.joinSession, payload);
    }

    startSession(partyId: PartyId): void {
        this.socket.emit(GAME_EVENTS.startSession, { partyId });
    }

    executeAttack(payload: ExecuteAttackPayload): void {
        this.socket.emit(GAME_EVENTS.executeAttack, payload);
    }

    chooseCombatPosture(payload: ChooseCombatPosturePayload): void {
        this.socket.emit(GAME_EVENTS.chooseCombatPosture, payload);
    }

    endTurn(payload: EndTurnPayload): void {
        this.socket.emit(GAME_EVENTS.endTurn, payload);
    }

    setInteractionAvailability(payload: SetInteractionAvailabilityPayload): void {
        this.socket.emit(GAME_EVENTS.setInteractionAvailability, payload);
    }

    leaveSession(payload: LeaveSessionPayload): void {
        this.socket.emit(GAME_EVENTS.leaveSession, payload);
    }

    getSnapshot(partyId: string): Promise<PartySnapshot | null> {
        return new Promise((resolve) => {
            this.socket.emit(
                GAME_EVENTS.getSnapshot,
                { partyId },
                (response: SnapshotResponse) => resolve(response.snapshot),
            );
        });
    }

    movePlayer(payload: MovePlayerPayload) {
        this.socket.emit(GAME_EVENTS.movePlayer, payload);
    }

    requestInspect(payload: RequestInspectPayload): void {
        this.socket.emit(GAME_EVENTS.requestInspect, payload);
    }

    toggleDebugMode(partyId: string, playerId: string): void {
        this.socket.emit(GAME_EVENTS.toggleDebugMode, { partyId, playerId });
    }

    disconnect(): void {
        this.socket.disconnect();
    }

}
