import { Character } from '@common/character';
import { SPAWN_LIMITS_BY_GRID_SIZE } from '@common/object-limits';
import { GameMode } from '@common/party';
import {
    clearWaitingState,
    getInitials,
    getMaxPlayersForGameSize,
    hasPersistedWaitingState,
    isWaitingStateComplete,
    parseOptionalNumber,
    persistWaitingState,
    readWaitingState,
    WAITING_STORAGE_KEYS,
} from './waiting-page.helpers';

describe('waiting-page.helpers', () => {
    const knownSizes = Object.keys(SPAWN_LIMITS_BY_GRID_SIZE).map(Number);
    const smallestSize = Math.min(...knownSizes);
    const largestSize = Math.max(...knownSizes);
    const middleSize = knownSizes.find((size) => size !== smallestSize && size !== largestSize) ?? smallestSize;
    const unknownSize = largestSize + smallestSize - 1;

    const testCharacter: Character = {
        name: 'Athena',
        avatar: 'athena.png',
        health: 6,
        speed: 4,
        attack: { base: 4, dice: 'd6' },
        defense: { base: 3, dice: 'd4' },
    };

    beforeEach(() => {
        sessionStorage.clear();
    });

    it('readWaitingState should merge navigation state and persisted values', () => {
        persistWaitingState(sessionStorage, {
            avatar: 'persisted-avatar.png',
            character: testCharacter,
            gameId: 'game-001',
            gameMode: GameMode.Ctf,
            gameSize: 20,
            lobbyId: 'lobby-001',
            maxPlayers: 6,
            name: 'Persisted Name',
            organizer: true,
            userId: 'user-persisted',
        });

        const state = readWaitingState(
            {
                name: 'Navigation Name',
                userId: 'user-navigation',
            },
            sessionStorage,
        );

        expect(state.lobbyId).toBe('lobby-001');
        expect(state.userId).toBe('user-navigation');
        expect(state.name).toBe('Navigation Name');
        expect(state.avatar).toBe('persisted-avatar.png');
        expect(state.gameMode).toBe(GameMode.Ctf);
        expect(state.character).toEqual(testCharacter);
    });

    it('hasPersistedWaitingState should return true only when required values are present', () => {
        persistWaitingState(sessionStorage, {
            avatar: 'avatar.png',
            character: testCharacter,
            gameId: 'game-001',
            gameMode: GameMode.Classic,
            gameSize: 10,
            lobbyId: 'lobby-001',
            maxPlayers: 2,
            name: 'Alice',
            organizer: false,
            userId: 'user-1',
        });

        expect(hasPersistedWaitingState(sessionStorage)).toBeTrue();

        sessionStorage.removeItem(WAITING_STORAGE_KEYS.userId);

        expect(hasPersistedWaitingState(sessionStorage)).toBeFalse();
    });

    it('isWaitingStateComplete should validate all required fields', () => {
        expect(
            isWaitingStateComplete({
                avatar: 'avatar.png',
                character: testCharacter,
                lobbyId: 'lobby-1',
                name: 'Alice',
                userId: 'user-1',
            }),
        ).toBeTrue();

        expect(
            isWaitingStateComplete({
                avatar: 'avatar.png',
                character: testCharacter,
                lobbyId: 'lobby-1',
                name: 'Alice',
            }),
        ).toBeFalse();
    });

    it('parseOptionalNumber should parse valid numbers and reject invalid values', () => {
        expect(parseOptionalNumber(largestSize)).toBe(largestSize);
        expect(parseOptionalNumber(String(middleSize))).toBe(middleSize);
        expect(parseOptionalNumber('  ')).toBeUndefined();
        expect(parseOptionalNumber('NaN')).toBeUndefined();
    });

    it('getMaxPlayersForGameSize should resolve spawn limits from the game size', () => {
        expect(getMaxPlayersForGameSize(smallestSize)).toBe(SPAWN_LIMITS_BY_GRID_SIZE[smallestSize].max);
        expect(getMaxPlayersForGameSize(String(largestSize))).toBe(SPAWN_LIMITS_BY_GRID_SIZE[largestSize].max);
        expect(getMaxPlayersForGameSize(unknownSize)).toBeUndefined();
    });

    it('persistWaitingState and clearWaitingState should write then clear storage keys', () => {
        persistWaitingState(sessionStorage, {
            avatar: 'avatar.png',
            character: testCharacter,
            gameId: 'game-001',
            gameMode: GameMode.Classic,
            gameSize: 10,
            lobbyId: 'lobby-001',
            maxPlayers: 2,
            name: 'Alice',
            organizer: false,
            userId: 'user-1',
        });

        expect(sessionStorage.getItem(WAITING_STORAGE_KEYS.lobbyId)).toBe('lobby-001');
        expect(sessionStorage.getItem(WAITING_STORAGE_KEYS.organizer)).toBe('false');

        clearWaitingState(sessionStorage);

        expect(sessionStorage.getItem(WAITING_STORAGE_KEYS.lobbyId)).toBeNull();
        expect(sessionStorage.getItem(WAITING_STORAGE_KEYS.userId)).toBeNull();
        expect(sessionStorage.getItem(WAITING_STORAGE_KEYS.character)).toBeNull();
    });

    it('getInitials should build initials from one or more words', () => {
        expect(getInitials(undefined)).toBe('');
        expect(getInitials('athena')).toBe('AT');
        expect(getInitials('Athena Zeus')).toBe('AZ');
        expect(getInitials('  Apollo   Hermes  ')).toBe('AH');
    });
});
