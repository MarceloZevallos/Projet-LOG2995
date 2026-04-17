import { Injectable } from '@angular/core';
import type { CreateSessionPayload, JoinSessionPayload } from '@common/game-session';
import { CombatState, EndGameStatistics, InspectInfo, PartyId, PartySnapshot, PlayerId, TurnState } from '@common/party';
import { BuffState } from '@common/player';
import { environment } from '@environments/environment';
import { map, Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import {
    ChooseBuffOptionPayload,
    ChooseCombatPosturePayload,
    CompleteCombatRoundAnimationPayload,
    ExecuteAttackPayload,
    ExecuteBuffPayload,
    MovePlayerPayload,
    RequestReverseDoorPayload,
    TileUpdatedPayload,
} from './game-socket.types';

interface EndTurnPayload {
    partyId: string;
    playerId: string;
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
    statistics?: EndGameStatistics;
}
export interface RequestFlagTransferPayload {
    partyId: PartyId;
    requesterId: PlayerId;
    targetId: PlayerId;
}

export interface RespondToFlagTransferPayload {
    partyId: PartyId;
    playerId: PlayerId;
    accept: boolean;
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
    executeBuff: 'executeBuff',
    incrementBuffs: 'incrementBuffs',
    chooseCombatPosture: 'chooseCombatPosture',
    chooseBuffOption: 'chooseBuffOption',
    completeCombatRoundAnimation: 'completeCombatRoundAnimation',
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
    requestReverseDoor: 'requestReverseDoor',
    tileUpdated: 'tileUpdated',
    requestFlagTransfer: 'requestFlagTransfer',
    respondToFlagTransfer: 'respondToFlagTransfer',

} as const;

@Injectable({
    providedIn: 'root',
})
export class GameSocketService {
    private readonly socket: Socket;

    constructor() {
        this.socket = io(environment.wsUrl, {
            transports: ['polling'],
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

    onBuffUpdated(): Observable<BuffState | undefined> {
        return this.onSessionUpdated().pipe(map(snapshot => snapshot.buff));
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

    onTileUpdated(): Observable<TileUpdatedPayload> {
        return new Observable((observer) => {
            this.socket.on(GAME_EVENTS.tileUpdated, (payload: TileUpdatedPayload) => observer.next(payload));
            return () => this.socket.off(GAME_EVENTS.tileUpdated);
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

    executeBuff(payload: ExecuteBuffPayload): void {
        this.socket.emit(GAME_EVENTS.executeBuff, payload);
    }

    incrementBuffs(): void {
        this.socket.emit(GAME_EVENTS.incrementBuffs);
    }

    reverseDoor(payload: RequestReverseDoorPayload): void {
        this.socket.emit(GAME_EVENTS.requestReverseDoor, payload);
    }

    chooseCombatPosture(payload: ChooseCombatPosturePayload): void {
        this.socket.emit(GAME_EVENTS.chooseCombatPosture, payload);
    }

    chooseBuffOption(payload: ChooseBuffOptionPayload): void {
        this.socket.emit(GAME_EVENTS.chooseBuffOption, payload);
    }

    completeCombatRoundAnimation(payload: CompleteCombatRoundAnimationPayload): void {
        this.socket.emit(GAME_EVENTS.completeCombatRoundAnimation, payload);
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

    requestFlagTransfer(payload: RequestFlagTransferPayload): void {
        this.socket.emit(GAME_EVENTS.requestFlagTransfer, payload);
    }

    respondToFlagTransfer(payload: RespondToFlagTransferPayload): void {
        this.socket.emit(GAME_EVENTS.respondToFlagTransfer, payload);
    }

    disconnect(): void {
        this.socket.disconnect();
    }
}
