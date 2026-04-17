import { DestroyRef, WritableSignal } from '@angular/core';
import { Router } from '@angular/router';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { ChatMessage, Lobby, LobbyPlayer } from '@app/services/lobby/lobby-client.types';
import { PartyService } from '@app/services/party/party.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { Character } from '@common/character';
import { GameMode } from '@common/party';

interface WaitingPageRuntimeContext {
    animationPreloadService: AnimationPreloadService;
    avatar: string;
    character?: Character;
    destroyRef: DestroyRef;
    gameId: string;
    gameMode?: GameMode;
    gameSize?: number;
    gameStarting: boolean;
    hasDispatchedLobbyExit: boolean;
    joinSocketService: JoinSocketService;
    leaveLobbyOnUnloadUrl: string;
    lobby: WritableSignal<Lobby | null>;
    lobbyClient: LobbyClientService;
    lobbyId: string;
    maxPlayers?: number;
    messages: WritableSignal<ChatMessage[]>;
    minPlayersStarting: number;
    name: string;
    notificationService: NotificationService;
    organizer: boolean;
    partyService: PartyService;
    players: WritableSignal<LobbyPlayer[]>;
    router: Router;
    userId: string;
}

interface WaitingPageRuntimeDependencies {
    animationPreloadService: AnimationPreloadService;
    destroyRef: DestroyRef;
    joinSocketService: JoinSocketService;
    leaveLobbyOnUnloadUrl: string;
    lobby: WritableSignal<Lobby | null>;
    lobbyClient: LobbyClientService;
    messages: WritableSignal<ChatMessage[]>;
    minPlayersStarting: number;
    notificationService: NotificationService;
    partyService: PartyService;
    players: WritableSignal<LobbyPlayer[]>;
    router: Router;
}

const VALID_GAME_MODES = new Set<GameMode>(Object.values(GameMode));

function normalizeText(value: string, label: string): string {
    if (typeof value !== 'string') {
        throw new Error(`${label} must be a string`);
    }
    return value.trim();
}

function normalizeMaxPlayers(value: number | undefined): number | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (!Number.isInteger(value) || value < 1) {
        return undefined;
    }
    return value;
}

function normalizeGameMode(value: GameMode | undefined): GameMode | undefined {
    if (value === undefined) {
        return undefined;
    }
    return VALID_GAME_MODES.has(value) ? value : undefined;
}

export interface WaitingPageRuntimeState {
    avatar: string;
    character?: Character;
    gameId: string;
    gameMode?: GameMode;
    gameSize?: number;
    gameStarting: boolean;
    hasDispatchedLobbyExit: boolean;
    lobbyId: string;
    maxPlayers?: number;
    name: string;
    organizer: boolean;
    userId: string;
}

export function createWaitingPageRuntimeContext(
    state: WaitingPageRuntimeState,
    dependencies: WaitingPageRuntimeDependencies,
): WaitingPageRuntimeContext {
    return {
        animationPreloadService: dependencies.animationPreloadService,
        get avatar() {
            return state.avatar;
        },
        set avatar(value: string) {
            state.avatar = normalizeText(value, 'avatar');
        },
        get character() {
            return state.character;
        },
        destroyRef: dependencies.destroyRef,
        get gameId() {
            return state.gameId;
        },
        set gameId(value: string) {
            state.gameId = normalizeText(value, 'gameId');
        },
        get gameMode() {
            return state.gameMode;
        },
        set gameMode(value: GameMode | undefined) {
            state.gameMode = normalizeGameMode(value);
        },
        get gameSize() {
            return state.gameSize;
        },
        get gameStarting() {
            return state.gameStarting;
        },
        set gameStarting(value: boolean) {
            state.gameStarting = value;
        },
        get hasDispatchedLobbyExit() {
            return state.hasDispatchedLobbyExit;
        },
        set hasDispatchedLobbyExit(value: boolean) {
            state.hasDispatchedLobbyExit = value;
        },
        joinSocketService: dependencies.joinSocketService,
        leaveLobbyOnUnloadUrl: dependencies.leaveLobbyOnUnloadUrl,
        lobby: dependencies.lobby,
        lobbyClient: dependencies.lobbyClient,
        get lobbyId() {
            return state.lobbyId;
        },
        set lobbyId(value: string) {
            state.lobbyId = normalizeText(value, 'lobbyId');
        },
        get maxPlayers() {
            return state.maxPlayers;
        },
        set maxPlayers(value: number | undefined) {
            state.maxPlayers = normalizeMaxPlayers(value);
        },
        messages: dependencies.messages,
        minPlayersStarting: dependencies.minPlayersStarting,
        get name() {
            return state.name;
        },
        set name(value: string) {
            state.name = normalizeText(value, 'name');
        },
        notificationService: dependencies.notificationService,
        get organizer() {
            return state.organizer;
        },
        set organizer(value: boolean) {
            state.organizer = value;
        },
        partyService: dependencies.partyService,
        players: dependencies.players,
        router: dependencies.router,
        get userId() {
            return state.userId;
        },
    };
}
