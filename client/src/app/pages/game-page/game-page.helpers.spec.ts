import { SelectorObject } from '@app/classes/selector-object';
import { Grid } from '@app/classes/grid';
import { GameMode as BoardGameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { canPlayersFight, renderSnapshotOnBoard } from './game-page.helpers';
import { GameMode as PartyGameMode, PartyPlayer, PartySnapshot, SessionState, TeamName, TurnPhase } from '@common/party';

describe('game-page.helpers', () => {
    it('renderSnapshotOnBoard should preserve the spawn object when a player respawns on it', () => {
        const board: Board = {
            description: 'Board',
            grid: new Grid(Size.Small),
            mode: BoardGameMode.Classic,
            name: 'Test',
            size: Size.Small,
        };
        const spawnCell = board.grid.cells[0][0];
        spawnCell.updateObject(new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small));

        const snapshot: PartySnapshot = {
            sanctuaries: [],
            combat: undefined,
            debugMode: false,
            gameId: 'game-test',
            id: 'party-test',
            mode: PartyGameMode.Classic,
            players: [createPlayer()],
            state: SessionState.Started,
            turn: {
                currentIndex: 0,
                order: ['host'],
                phase: TurnPhase.Turn,
                preTurnRemainingSeconds: 3,
                turnRemainingSeconds: 30,
            },
            visibleSpawns: [{ row: 0, col: 0 }],
            flag: undefined,
        };

        renderSnapshotOnBoard(board, snapshot, [{ row: 0, col: 0 }]);

        expect(spawnCell.objectPath).toBe('assets/objects/spawn.png');
        expect(spawnCell.isAvatar).toBeTrue();
        expect(spawnCell.avatarPath).toBe('assets/avatars/Host.png');
    });

    it('renderSnapshotOnBoard should keep spawn textures visible even when a spawn is not highlighted', () => {
        const board: Board = {
            description: 'Board',
            grid: new Grid(Size.Small),
            mode: BoardGameMode.Classic,
            name: 'Test',
            size: Size.Small,
        };
        const visibleSpawnCell = board.grid.cells[0][0];
        const hiddenSpawnCell = board.grid.cells[1][0];
        visibleSpawnCell.updateObject(new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small));
        hiddenSpawnCell.updateObject(new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small));

        const snapshot: PartySnapshot = {
            sanctuaries: [],
            combat: undefined,
            debugMode: false,
            gameId: 'game-test',
            id: 'party-test',
            mode: PartyGameMode.Classic,
            players: [],
            state: SessionState.Started,
            turn: {
                currentIndex: 0,
                order: [],
                phase: TurnPhase.Turn,
                preTurnRemainingSeconds: 3,
                turnRemainingSeconds: 30,
            },
            visibleSpawns: [{ row: 0, col: 0 }],
            flag: undefined,
        };

        renderSnapshotOnBoard(board, snapshot, [{ row: 0, col: 0 }, { row: 0, col: 1 }]);

        expect(visibleSpawnCell.objectPath).toBe('assets/objects/spawn.png');
        expect(visibleSpawnCell.isUnusedSpawnPoint).toBeTrue();
        expect(hiddenSpawnCell.objectPath).toBe('assets/objects/spawn.png');
        expect(hiddenSpawnCell.isUnusedSpawnPoint).toBeFalse();
    });

    it('renderSnapshotOnBoard should render the flag on the board when no player is carrying it', () => {
        const board: Board = {
            description: 'Board',
            grid: new Grid(Size.Small),
            mode: BoardGameMode.Ctf,
            name: 'Test',
            size: Size.Small,
        };

        const snapshot: PartySnapshot = {
            sanctuaries: [],
            combat: undefined,
            debugMode: false,
            gameId: 'game-test',
            id: 'party-test',
            mode: PartyGameMode.Ctf,
            players: [],
            state: SessionState.Started,
            turn: {
                currentIndex: 0,
                order: [],
                phase: TurnPhase.Turn,
                preTurnRemainingSeconds: 3,
                turnRemainingSeconds: 30,
            },
            visibleSpawns: [],
            flag: { row: 2, col: 2 },
        };

        renderSnapshotOnBoard(board, snapshot, []);

        expect(board.grid.cells[2][2].object?.texture).toBe('flag');
        expect(board.grid.cells[2][2].objectPath).toBe('assets/objects/flag.png');
    });

    it('renderSnapshotOnBoard should restore spawn texture after the flag is picked up from a spawn tile', () => {
        const board: Board = {
            description: 'Board',
            grid: new Grid(Size.Small),
            mode: BoardGameMode.Ctf,
            name: 'Test',
            size: Size.Small,
        };

        const spawnCell = board.grid.cells[2][2];
        spawnCell.updateObject(new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small));
        const spawnPoint = { row: 2, col: 2 };

        const snapshotWithFlag: PartySnapshot = {
            combat: undefined,
            debugMode: false,
            gameId: 'game-test',
            id: 'party-test',
            mode: PartyGameMode.Ctf,
            players: [],
            state: SessionState.Started,
            sanctuaries: [],
            turn: {
                currentIndex: 0,
                order: [],
                phase: TurnPhase.Turn,
                preTurnRemainingSeconds: 3,
                turnRemainingSeconds: 30,
            },
            visibleSpawns: [spawnPoint],
            flag: spawnPoint,
        };

        const snapshotAfterPickup: PartySnapshot = {
            ...snapshotWithFlag,
            flag: undefined,
        };

        renderSnapshotOnBoard(board, snapshotWithFlag, [spawnPoint]);
        expect(spawnCell.objectPath).toBe('assets/objects/flag.png');

        renderSnapshotOnBoard(board, snapshotAfterPickup, [spawnPoint]);
        expect(spawnCell.objectPath).toBe('assets/objects/spawn.png');
    });

    it('canPlayersFight should block teammates and allow adjacent opponents', () => {
        const player = createPlayer();
        const sameTeamTarget = createPlayer('target-1', TeamName.TheOlympians, { row: 0, col: 1 });
        const opponentTarget = createPlayer('target-2', TeamName.TheTitans, { row: 0, col: 1 });

        expect(canPlayersFight(player, sameTeamTarget, 1)).toBeFalse();
        expect(canPlayersFight(player, opponentTarget, 1)).toBeTrue();
    });
});

function createPlayer(
    id = 'host',
    team: TeamName | null = TeamName.TheOlympians,
    position = { row: 0, col: 0 },
): PartyPlayer {
    return {
        attributes: {
            avatar: 'assets/avatars/Host.png',
            dice: { attack: 'd6', defense: 'd4' },
            id,
            initialSpawn: { row: 0, col: 0 },
            isOrganizer: true,
            name: id,
            stats: { attack: 4, defense: 4, maxHealth: 6, speed: 4 },
        },
        state: {
            abandoned: false,
            actionLeft: 1,
            active: true,
            carriedFlag: undefined,
            health: 6,
            movementLeft: 4,
            position,
            spawn: { row: 0, col: 0 },
            team,
            victories: 0,
            visitedTilesCount: 0,
            visitedTilesPercentage: 0,
            buff: {
                attack: {},
                health: {},
            },
        },
    };
}
