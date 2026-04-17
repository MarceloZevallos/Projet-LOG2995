import { Character } from '@common/character';
import { SPAWN_LIMITS_BY_GRID_SIZE } from '@common/object-limits';
import { GameMode } from '@common/party';

export interface WaitingState {
    lobbyId?: string;
    userId?: string;
    gameId?: string;
    gameMode?: GameMode;
    maxPlayers?: number | string;
    gameSize?: number | string;
    character?: Character | null;
    name?: string;
    avatar?: string;
    organizer?: boolean | string;
    winnerName?: string;
    winnerAvatar?: string;
}

export interface PersistedWaitingState extends WaitingState {
    organizer: boolean;
}

export const WAITING_STORAGE_KEYS = {
    lobbyId: 'waiting.lobbyId',
    userId: 'waiting.userId',
    gameId: 'waiting.gameId',
    gameMode: 'waiting.gameMode',
    maxPlayers: 'waiting.maxPlayers',
    gameSize: 'waiting.gameSize',
    name: 'waiting.name',
    avatar: 'waiting.avatar',
    character: 'waiting.character',
    organizer: 'waiting.organizer',
    winnerName: 'waiting.winnerName',
    winnerAvatar: 'waiting.winnerAvatar',
} as const;

export function readWaitingState(navigationState: WaitingState, storage: Storage): WaitingState {
    const storedCharacter = readStoredCharacter(storage);

    return {
        lobbyId: firstString(navigationState.lobbyId, storage.getItem(WAITING_STORAGE_KEYS.lobbyId)),
        userId: firstString(navigationState.userId, storage.getItem(WAITING_STORAGE_KEYS.userId)),
        gameId: firstString(navigationState.gameId, storage.getItem(WAITING_STORAGE_KEYS.gameId)),
        gameMode: firstString(navigationState.gameMode, storage.getItem(WAITING_STORAGE_KEYS.gameMode)) as GameMode | undefined,
        maxPlayers: firstDefined(navigationState.maxPlayers, storage.getItem(WAITING_STORAGE_KEYS.maxPlayers) ?? undefined),
        gameSize: firstDefined(navigationState.gameSize, storage.getItem(WAITING_STORAGE_KEYS.gameSize) ?? undefined),
        character: isCharacter(navigationState.character) ? navigationState.character : storedCharacter,
        name: firstString(navigationState.name, storage.getItem(WAITING_STORAGE_KEYS.name)),
        avatar: firstString(navigationState.avatar, storage.getItem(WAITING_STORAGE_KEYS.avatar)),
        organizer: firstDefined(navigationState.organizer, storage.getItem(WAITING_STORAGE_KEYS.organizer) ?? undefined),
        winnerName: firstString(navigationState.winnerName, storage.getItem(WAITING_STORAGE_KEYS.winnerName)),
        winnerAvatar: firstString(navigationState.winnerAvatar, storage.getItem(WAITING_STORAGE_KEYS.winnerAvatar)),
    };
}

export function hasPersistedWaitingState(storage: Storage): boolean {
    return hasNonEmptyStoredValue(storage, WAITING_STORAGE_KEYS.lobbyId)
        && hasNonEmptyStoredValue(storage, WAITING_STORAGE_KEYS.userId)
        && hasNonEmptyStoredValue(storage, WAITING_STORAGE_KEYS.name)
        && hasNonEmptyStoredValue(storage, WAITING_STORAGE_KEYS.avatar)
        && !!readStoredCharacter(storage);
}

export function isWaitingStateComplete(state: WaitingState): boolean {
    return hasNonEmptyString(state.lobbyId)
        && hasNonEmptyString(state.userId)
        && hasNonEmptyString(state.name)
        && hasNonEmptyString(state.avatar)
        && isCharacter(state.character);
}

export function isCharacter(value: unknown): value is Character {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as Character;
    return typeof candidate.name === 'string'
        && typeof candidate.avatar === 'string'
        && typeof candidate.health === 'number'
        && typeof candidate.speed === 'number'
        && typeof candidate.attack?.base === 'number'
        && typeof candidate.attack?.dice === 'string'
        && typeof candidate.defense?.base === 'number'
        && typeof candidate.defense?.dice === 'string';
}

export function parseOptionalNumber(value: number | string | undefined): number | undefined {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value !== 'string' || value.trim().length === 0) return undefined;

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

export function getMaxPlayersForGameSize(size: number | string | undefined): number | undefined {
    const normalizedSize = parseOptionalNumber(size);
    if (normalizedSize === undefined) return undefined;
    return SPAWN_LIMITS_BY_GRID_SIZE[normalizedSize]?.max;
}

export function persistWaitingState(storage: Storage, state: PersistedWaitingState): void {
    if (state.lobbyId) storage.setItem(WAITING_STORAGE_KEYS.lobbyId, state.lobbyId);
    if (state.userId) storage.setItem(WAITING_STORAGE_KEYS.userId, state.userId);
    if (state.gameId) storage.setItem(WAITING_STORAGE_KEYS.gameId, state.gameId);
    else storage.removeItem(WAITING_STORAGE_KEYS.gameId);
    if (state.gameMode) storage.setItem(WAITING_STORAGE_KEYS.gameMode, state.gameMode);
    else storage.removeItem(WAITING_STORAGE_KEYS.gameMode);
    if (typeof state.maxPlayers === 'number') storage.setItem(WAITING_STORAGE_KEYS.maxPlayers, String(state.maxPlayers));
    else storage.removeItem(WAITING_STORAGE_KEYS.maxPlayers);
    if (typeof state.gameSize === 'number') storage.setItem(WAITING_STORAGE_KEYS.gameSize, String(state.gameSize));
    else storage.removeItem(WAITING_STORAGE_KEYS.gameSize);
    if (state.name) storage.setItem(WAITING_STORAGE_KEYS.name, state.name);
    if (state.avatar) storage.setItem(WAITING_STORAGE_KEYS.avatar, state.avatar);
    if (state.character) storage.setItem(WAITING_STORAGE_KEYS.character, JSON.stringify(state.character));
    storage.setItem(WAITING_STORAGE_KEYS.organizer, String(state.organizer));
}

export function clearWaitingState(storage: Storage): void {
    for (const storageKey of Object.values(WAITING_STORAGE_KEYS)) {
        storage.removeItem(storageKey);
    }
}

export function getInitials(name: string | undefined): string {
    if (!name) return '';
    const parts = name.trim().split(/\s+/);
    if (!parts.length) return '';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

function readStoredCharacter(storage: Storage): Character | undefined {
    const rawCharacter = storage.getItem(WAITING_STORAGE_KEYS.character);
    if (!rawCharacter) return undefined;

    try {
        const character = JSON.parse(rawCharacter) as unknown;
        return isCharacter(character) ? character : undefined;
    } catch {
        return undefined;
    }
}

function firstDefined<T>(...values: (T | null | undefined)[]): T | undefined {
    return values.find((value) => value !== undefined && value !== null);
}

function firstString(...values: (string | null | undefined)[]): string | undefined {
    return values.find((value): value is string => typeof value === 'string' && value.length > 0);
}

function hasNonEmptyStoredValue(storage: Storage, key: string): boolean {
    return hasNonEmptyString(storage.getItem(key));
}

function hasNonEmptyString(value: string | null | undefined): value is string {
    return typeof value === 'string' && value.trim().length > 0;
}
