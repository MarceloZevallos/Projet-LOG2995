import { GridCoord } from '@common/game';
import { GameMode, PartyPlayer, PartySnapshot, SessionState, TeamName, TurnPhase } from '@common/party';
import { SessionEntry } from './game-session.types';
import { TILE_DOOR_CLOSED_ID, TILE_ICE_ID, TILE_WALL_ID } from './game-session.utils';
import { getReachableDestinations } from './virtual-player-engine.helpers';
import {
    CARDINAL_DIRECTIONS,
    coordKey,
    getDistanceMapToAttackPositions,
    getDistanceMapToOpponentPositions,
    getDistanceMapToTargetPositions,
    parseCoordKey,
} from './virtual-player-pathing.utils';

describe('virtual-player-pathing.utils', () => {
    const gridSize = CARDINAL_DIRECTIONS.length - 1;
    const doorCorridorSize = CARDINAL_DIRECTIONS.length + 1;
    const softBlockerDistance = 5;
    const reservedTilePenalty = 5;
    const rerouteDistance = 4;

    it('coordKey and parseCoordKey should convert coordinates both ways', () => {
        const coord: GridCoord = { row: 4, col: 2 };
        const encoded = coordKey(coord);

        expect(encoded).toBe('4:2');
        expect(parseCoordKey(encoded)).toEqual(coord);
    });

    it('getDistanceMapToAttackPositions should seed distances from reachable adjacent opponent tiles', () => {
        const player = createPlayer('p1', { row: 0, col: 0 });
        const opponent = createPlayer('p2', { row: 1, col: 1 });
        const blockingPlayer = createPlayer('p3', { row: 1, col: 0 });
        const grid = createBaseGrid(gridSize);
        grid[2][1] = TILE_WALL_ID;
        const sessionState = createSessionState(grid, [player, opponent, blockingPlayer]);

        const distanceMap = getDistanceMapToAttackPositions(
            sessionState,
            [opponent],
            player.attributes.id,
        );

        expect(distanceMap.get(coordKey({ row: 0, col: 1 }))).toBe(0);
        expect(distanceMap.get(coordKey({ row: 1, col: 2 }))).toBeUndefined();
        expect(distanceMap.get(coordKey({ row: 1, col: 0 }))).toBeUndefined();
        expect(distanceMap.get(coordKey({ row: 2, col: 1 }))).toBe(0);
    });

    it('getDistanceMapToOpponentPositions should include occupied opponent positions as sources', () => {
        const player = createPlayer('p1', { row: 0, col: 0 });
        const opponentA = createPlayer('p2', { row: 1, col: 1 });
        const opponentB = createPlayer('p3', { row: 2, col: 2 });
        const sessionState = createSessionState(createBaseGrid(gridSize), [player, opponentA, opponentB]);

        const distanceMap = getDistanceMapToOpponentPositions(
            sessionState,
            [opponentA, opponentB],
            player.attributes.id,
        );

        expect(distanceMap.get(coordKey(opponentA.state.position))).toBe(0);
        expect(distanceMap.get(coordKey(opponentB.state.position))).toBe(0);
    });

    it('getDistanceMapToTargetPositions should keep a finite heuristic distance through closed doors', () => {
        const player = createPlayer('p1', { row: 0, col: 1 });
        const target = { row: doorCorridorSize - 1, col: 1 };
        const grid = createBaseGrid(doorCorridorSize);
        for (const column of grid) {
            for (let row = 0; row < column.length; row++) {
                column[row] = TILE_WALL_ID;
            }
        }

        for (let row = 0; row <= target.row; row++) {
            grid[target.col][row] = 0;
        }
        grid[1][2] = TILE_DOOR_CLOSED_ID;

        const sessionState = createSessionState(grid, [player]);
        const distanceMap = getDistanceMapToTargetPositions(sessionState, [target], player.attributes.id);

        expect(distanceMap.get(coordKey(player.state.position))).toBe(target.row - player.state.position.row);
    });

    it('getDistanceMapToTargetPositions should treat CTF allies as soft blockers with a penalty', () => {
        const player = createPlayer('jv-1', { row: 0, col: 0 });
        const alliedBlocker = createPlayer('jv-2', { row: 1, col: 0 });
        player.state.team = TeamName.TheOlympians;
        alliedBlocker.state.team = TeamName.TheOlympians;

        const target = { row: 2, col: 0 };
        const grid = createBaseGrid(gridSize);
        for (const column of grid) {
            for (let row = 0; row < column.length; row++) {
                column[row] = TILE_WALL_ID;
            }
        }
        for (let row = 0; row <= target.row; row++) {
            grid[0][row] = 0;
        }

        const sessionState = createSessionState(grid, [player, alliedBlocker], GameMode.Ctf);
        const distanceMap = getDistanceMapToTargetPositions(sessionState, [target], player.attributes.id);

        expect(distanceMap.get(coordKey(player.state.position))).toBe(softBlockerDistance);
    });

    it('getDistanceMapToTargetPositions should heavily penalize reserved tiles during planning', () => {
        const player = createPlayer('jv-1', { row: 0, col: 0 });
        const target = { row: 2, col: 0 };
        const reservedTile = { row: 1, col: 0 };
        const grid = createBaseGrid(gridSize);
        for (const column of grid) {
            for (let row = 0; row < column.length; row++) {
                column[row] = TILE_WALL_ID;
            }
        }
        for (let row = 0; row <= target.row; row++) {
            grid[0][row] = 0;
        }

        const sessionState = createSessionState(grid, [player], GameMode.Ctf);
        const distanceMap = getDistanceMapToTargetPositions(
            sessionState,
            [target],
            player.attributes.id,
            false,
            {
                reservedTileKeys: new Set([coordKey(reservedTile)]),
                reservedTilePenalty,
            },
        );

        expect(distanceMap.get(coordKey(player.state.position))).toBe(2 + reservedTilePenalty);
    });

    it('getDistanceMapToTargetPositions should keep enemies as hard blockers unless explicitly attackable', () => {
        const player = createPlayer('jv-1', { row: 0, col: 0 });
        const enemyBlocker = createPlayer('jv-2', { row: 1, col: 0 });
        player.state.team = TeamName.TheOlympians;
        enemyBlocker.state.team = TeamName.TheTitans;

        const target = { row: 2, col: 0 };
        const grid = createBaseGrid(gridSize);
        for (const column of grid) {
            for (let row = 0; row < column.length; row++) {
                column[row] = TILE_WALL_ID;
            }
        }
        for (let row = 0; row <= target.row; row++) {
            grid[0][row] = 0;
        }

        const sessionState = createSessionState(grid, [player, enemyBlocker], GameMode.Ctf);
        const blockedDistanceMap = getDistanceMapToTargetPositions(sessionState, [target], player.attributes.id);
        expect(blockedDistanceMap.get(coordKey(player.state.position))).toBeUndefined();

        const attackableDistanceMap = getDistanceMapToTargetPositions(
            sessionState,
            [target],
            player.attributes.id,
            false,
            { attackableEnemyTileKeys: new Set([coordKey(enemyBlocker.state.position)]) },
        );
        expect(attackableDistanceMap.get(coordKey(player.state.position))).toBe(2);
    });

    it('getDistanceMapToTargetPositions should route around heavily congested tiles when alternatives exist', () => {
        const player = createPlayer('jv-1', { row: 0, col: 0 });
        const target = { row: 0, col: 2 };
        const grid = createBaseGrid(gridSize);
        const congestedMidTile = { row: 0, col: 1 };
        const congestionCostByCoord = new Map<string, number>([[coordKey(congestedMidTile), reservedTilePenalty]]);
        const sessionState = createSessionState(grid, [player]);

        const distanceMap = getDistanceMapToTargetPositions(
            sessionState,
            [target],
            player.attributes.id,
            false,
            { congestionCostByCoord },
        );

        expect(distanceMap.get(coordKey(player.state.position))).toBe(rerouteDistance);
    });

    it('getReachableDestinations should keep zero-cost ice tiles selectable', () => {
        const player = createPlayer('p1', { row: 0, col: 0 });
        const grid = createBaseGrid(gridSize);
        grid[0][1] = TILE_ICE_ID;
        const pathing = {
            previousCoordByCoord: new Map<string, string>([[coordKey({ row: 0, col: 1 }), coordKey(player.state.position)]]),
            travelCostByCoord: new Map<string, number>([
                [coordKey(player.state.position), 0],
                [coordKey({ row: 0, col: 1 }), 0],
            ]),
        };

        expect(getReachableDestinations(pathing)).toContainEqual({ row: 0, col: 1 });
    });

    it('CARDINAL_DIRECTIONS should expose the four orthogonal vectors', () => {
        expect(CARDINAL_DIRECTIONS).toEqual([
            { row: -1, col: 0 },
            { row: 1, col: 0 },
            { row: 0, col: -1 },
            { row: 0, col: 1 },
        ]);
    });
});

function createBaseGrid(size: number): number[][] {
    return Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
}

function createSessionState(grid: number[][], players: PartyPlayer[], mode: GameMode = GameMode.Classic): SessionEntry {
    const snapshot: PartySnapshot = {
        combat: undefined,
        debugMode: false,
        flag: undefined,
        gameId: 'game-1',
        id: 'party-1',
        mode,
        players,
        state: SessionState.Started,
        sanctuaries: [],
        turn: {
            currentIndex: 0,
            order: players.map((player) => player.attributes.id),
            phase: TurnPhase.Turn,
            preTurnRemainingSeconds: 3,
            turnRemainingSeconds: 30,
        },
        visibleSpawns: [],
    };

    return {
        combatAnimationFreezeSeconds: 0,
        combatFeedbackCounter: 0,
        flagHolderPlayerIds: new Set(),
        grid,
        interactionByPlayer: new Map(),
        manipulatedDoorTiles: new Set(),
        pendingCombatRoundAnimationPlayers: new Set(),
        pendingVirtualCombatDelayByPlayer: new Map(),
        pendingVirtualTurnDelaySeconds: null,
        pendingVirtualTurnPlayerId: null,
        lastVirtualMoveByPlayerId: new Map(),
        remainingSpawns: [],
        snapshot,
        totalDoorTiles: 0,
        totalSanctuaries: 0,
        totalVisitableTiles: 0,
        usedSanctuaries: new Set(),
        visitedTilesByPlayer: new Map(),
    };
}

function createPlayer(id: string, position: GridCoord): PartyPlayer {
    return {
        attributes: {
            avatar: `${id}.png`,
            dice: { attack: 'd6', defense: 'd4' },
            id,
            initialSpawn: { ...position },
            name: id,
            stats: { attack: 4, defense: 4, maxHealth: 6, speed: 4 },
        },
        state: {
            actionLeft: 1,
            active: true,
            carriedFlag: undefined,
            health: 6,
            movementLeft: 4,
            position: { ...position },
            spawn: { ...position },
            team: null,
            victories: 0,
            buff: {
                attack: {},
                health: {},
            },
        },
    };
}
