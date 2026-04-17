import { JoinableGame } from '@common/joinable-game';
import { SPAWN_LIMITS_BY_GRID_SIZE } from '@common/object-limits';
import { getJoinableGameMaxPlayers, getJoinableGamePlayerCount, isJoinableGameFull } from '@common/joinable-game.utils';

describe('joinable-game.utils (client)', () => {
    it('getJoinableGameMaxPlayers should use spawn limits when size is known', () => {
        const joinableGame = createJoinableGame({ currentPlayers: 0, playerSocketIds: [], size: 20 });
        expect(getJoinableGameMaxPlayers(joinableGame)).toBe(SPAWN_LIMITS_BY_GRID_SIZE[joinableGame.game.size].max);
    });

    it('getJoinableGameMaxPlayers should fallback to grid size when declared size is invalid', () => {
        const joinableGame = createJoinableGame({ currentPlayers: 0, playerSocketIds: [], size: 2, gridSize: 20 });
        expect(getJoinableGameMaxPlayers(joinableGame)).toBe(SPAWN_LIMITS_BY_GRID_SIZE[20].max);
    });

    it('getJoinableGamePlayerCount should prefer currentPlayers over socket count', () => {
        const joinableGame = createJoinableGame({
            currentPlayers: 3,
            playerSocketIds: ['s1', 's2', 's3', 's4'],
            size: 10,
        });

        expect(getJoinableGamePlayerCount(joinableGame)).toBe(
            joinableGame.currentPlayers ?? joinableGame.playerSocketIds.length,
        );
    });

    it('isJoinableGameFull should compare player count against resolved max players', () => {
        const joinableGame = createJoinableGame({
            currentPlayers: 2,
            playerSocketIds: ['s1', 's2'],
            size: 10,
        });

        expect(isJoinableGameFull(joinableGame)).toBeTrue();
    });
});

function createJoinableGame(
    values: {
        currentPlayers: number;
        playerSocketIds: string[];
        size: number;
        gridSize?: number;
    },
): JoinableGame {
    const gridSize = values.gridSize ?? values.size;
    return {
        characterCreationSocketIds: [],
        currentPlayers: values.currentPlayers,
        game: {
            description: 'desc',
            grid: Array.from({ length: gridSize }, () => Array.from({ length: gridSize }, () => 0)),
            isHidden: false,
            lastModified: new Date('2026-01-01T00:00:00'),
            listIndex: 0,
            mode: 0,
            name: 'Game',
            previewImage: '',
            size: values.size,
        },
        playerSocketIds: values.playerSocketIds,
        reservedAvatars: [],
        roomId: 'room-1',
        selectedAvatars: [],
    };
}
