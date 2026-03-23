import { ChatMessage } from '@app/services/lobby/lobby-client.service';
import { Character } from '@common/character';

export interface WaitingState {
    lobbyId?: string;
    userId?: string;
    gameId?: string;
    maxPlayers?: number | string;
    character?: Character | null;
    name?: string;
    avatar?: string;
    organizer?: boolean | string;
}

export interface PersistedWaitingState extends WaitingState {
    organizer: boolean;
}

export const WAITING_STORAGE_KEYS = {
    lobbyId: 'waiting.lobbyId',
    userId: 'waiting.userId',
    gameId: 'waiting.gameId',
    maxPlayers: 'waiting.maxPlayers',
    name: 'waiting.name',
    avatar: 'waiting.avatar',
    character: 'waiting.character',
    organizer: 'waiting.organizer',
} as const;

export function readWaitingState(navigationState: WaitingState, storage: Storage): WaitingState {
    const storedCharacter = readStoredCharacter(storage);

    return {
        lobbyId: firstString(navigationState.lobbyId, storage.getItem(WAITING_STORAGE_KEYS.lobbyId)),
        userId: firstString(navigationState.userId, storage.getItem(WAITING_STORAGE_KEYS.userId)),
        gameId: firstString(navigationState.gameId, storage.getItem(WAITING_STORAGE_KEYS.gameId)),
        maxPlayers: firstDefined(navigationState.maxPlayers, storage.getItem(WAITING_STORAGE_KEYS.maxPlayers) ?? undefined),
        character: isCharacter(navigationState.character) ? navigationState.character : storedCharacter,
        name: firstString(navigationState.name, storage.getItem(WAITING_STORAGE_KEYS.name)),
        avatar: firstString(navigationState.avatar, storage.getItem(WAITING_STORAGE_KEYS.avatar)),
        organizer: firstDefined(navigationState.organizer, storage.getItem(WAITING_STORAGE_KEYS.organizer) ?? undefined),
    };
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

export function persistWaitingState(storage: Storage, state: PersistedWaitingState): void {
    if (state.lobbyId) storage.setItem(WAITING_STORAGE_KEYS.lobbyId, state.lobbyId);
    if (state.userId) storage.setItem(WAITING_STORAGE_KEYS.userId, state.userId);
    if (state.gameId) storage.setItem(WAITING_STORAGE_KEYS.gameId, state.gameId);
    else storage.removeItem(WAITING_STORAGE_KEYS.gameId);
    if (typeof state.maxPlayers === 'number') storage.setItem(WAITING_STORAGE_KEYS.maxPlayers, String(state.maxPlayers));
    else storage.removeItem(WAITING_STORAGE_KEYS.maxPlayers);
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

export function formatTime(at?: string): string {
    if (!at) return '';
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return '';
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
}

export function createPlayerRemovedMessage(name: string, reason: string): ChatMessage {
    if (reason === 'kicked_by_organizer') return createSystemMessage(`${name} a été expulsé par l'organisateur`);
    if (reason === 'disconnected') return createSystemMessage(`${name} a été déconnecté`);
    if (reason === 'left') return createSystemMessage(`${name} a quitté la salle`);
    return createSystemMessage(`${name} a été retiré de la salle`);
}

export function getAuthorColor(message: ChatMessage): string {
    const colors = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'];
    const hashMultiplier = 31;
    if (message.userId === 'system') return 'rgba(255,255,255,0.55)';

    const normalizedName = message.name?.trim().toLowerCase();
    const colorKey = normalizedName && normalizedName.length > 0 ? normalizedName : message.userId;
    let hash = 0;
    for (const char of colorKey) {
        hash = (hash * hashMultiplier + char.charCodeAt(0)) % colors.length;
    }
    return colors[hash];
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

function createSystemMessage(message: string): ChatMessage {
    return {
        userId: 'system',
        name: 'Systeme',
        message,
        at: new Date().toISOString(),
    };
}

function firstDefined<T>(...values: (T | null | undefined)[]): T | undefined {
    return values.find((value) => value !== undefined && value !== null);
}

function firstString(...values: (string | null | undefined)[]): string | undefined {
    return values.find((value): value is string => typeof value === 'string' && value.length > 0);
}
