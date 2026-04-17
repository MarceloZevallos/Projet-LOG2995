import { GridCoord } from '@common/game';
import { GameMode, PartyPlayer, PartySnapshot, SessionState, TeamName, TurnPhase } from '@common/party';
import { SessionEntry } from './game-session.types';
import { TILE_DOOR_CLOSED_ID, TILE_WALL_ID } from './game-session.utils';
import { VirtualPlayerEngine } from './virtual-player-engine';

const GRID_SIZE = 4;
const START_COORD = { row: 0, col: 0 };
const FIRST_STEP_COORD = { row: 1, col: 0 };
const SIDE_STEP_COORD = { row: 0, col: 1 };
const BLOCKING_DOOR_COORD = { row: 2, col: 0 };
const OPPONENT_COORD = { row: 3, col: 3 };
const SAME_TURN_DELAY_SECONDS = 0;

describe('VirtualPlayerEngine exploration fallback', () => {
    it('handleTurnTick should move when strategic targets are unreachable but reachable tiles exist', () => {
        const virtualPlayer = createPlayer('jv-1', START_COORD, true);
        const opponent = createPlayer('p2', OPPONENT_COORD);
        const snapshot = createSnapshot([virtualPlayer, opponent]);
        const sessionState = createSessionEntry(snapshot, createDisconnectedGrid());
        sessionState.pendingVirtualTurnPlayerId = virtualPlayer.attributes.id;
        sessionState.pendingVirtualTurnDelaySeconds = SAME_TURN_DELAY_SECONDS;

        const callbacks = createCallbacks(snapshot, virtualPlayer);
        const engine = new VirtualPlayerEngine(callbacks);

        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        expect(callbacks.movePlayer).toHaveBeenCalled();
        expect(callbacks.advanceToNextPlayer).not.toHaveBeenCalled();
        expect(virtualPlayer.state.position).toEqual(FIRST_STEP_COORD);
    });

    it('handleTurnTick should try opening an adjacent closed door before skipping after a failed move', () => {
        const virtualPlayer = createPlayer('jv-1', START_COORD, true);
        const opponent = createPlayer('p2', { row: 0, col: 2 });
        const snapshot = createSnapshot([virtualPlayer, opponent]);
        const grid = createOpenGrid();
        grid[0][1] = TILE_DOOR_CLOSED_ID;
        const sessionState = createSessionEntry(snapshot, grid);
        sessionState.pendingVirtualTurnPlayerId = virtualPlayer.attributes.id;
        sessionState.pendingVirtualTurnDelaySeconds = SAME_TURN_DELAY_SECONDS;

        const callbacks = createCallbacks(snapshot, virtualPlayer);
        callbacks.movePlayer.mockReturnValue(undefined);
        callbacks.reverseDoor.mockImplementation(() => snapshot);
        const engine = new VirtualPlayerEngine(callbacks);

        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        expect(callbacks.reverseDoor).toHaveBeenCalledWith(snapshot.id, 'jv-1', FIRST_STEP_COORD);
        expect(callbacks.advanceToNextPlayer).not.toHaveBeenCalled();
    });

    it('handleTurnTick should prioritize approaching closed doors before beneficial objects', () => {
        const virtualPlayer = createPlayer('jv-1', START_COORD, true);
        const snapshot = createSnapshot([virtualPlayer]);
        snapshot.objects = {
            attackSanctuaries: [{ row: 0, col: 2 }],
            healthSanctuaries: [],
            spawn: [],
        };
        const grid = createOpenGrid();
        grid[BLOCKING_DOOR_COORD.col][BLOCKING_DOOR_COORD.row] = TILE_DOOR_CLOSED_ID;
        const sessionState = createSessionEntry(snapshot, grid);
        sessionState.pendingVirtualTurnPlayerId = virtualPlayer.attributes.id;
        sessionState.pendingVirtualTurnDelaySeconds = SAME_TURN_DELAY_SECONDS;

        const callbacks = createCallbacks(snapshot, virtualPlayer);
        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        expect(callbacks.movePlayer).toHaveBeenCalledWith(snapshot.id, 'jv-1', FIRST_STEP_COORD, false, expect.anything());
    });

    it('handleTurnTick should attack an adjacent opponent when movement is blocked and no destination is reachable', () => {
        const virtualPlayer = createPlayer('jv-1', START_COORD, true);
        virtualPlayer.attributes.virtualProfile = 'defensive';
        const blockingOpponent = createPlayer('p2', FIRST_STEP_COORD);
        const snapshot = createSnapshot([virtualPlayer, blockingOpponent]);
        const grid = createOpenGrid();
        grid[1][0] = TILE_WALL_ID;
        const sessionState = createSessionEntry(snapshot, grid);
        sessionState.pendingVirtualTurnPlayerId = virtualPlayer.attributes.id;
        sessionState.pendingVirtualTurnDelaySeconds = SAME_TURN_DELAY_SECONDS;

        const callbacks = createCallbacks(snapshot, virtualPlayer);
        callbacks.executeAttack.mockReturnValue(snapshot);
        const engine = new VirtualPlayerEngine(callbacks);

        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        expect(callbacks.executeAttack).toHaveBeenCalledWith(snapshot.id, 'jv-1', 'p2');
        expect(callbacks.advanceToNextPlayer).not.toHaveBeenCalled();
    });

    it('handleTurnTick should keep progressing in CTF when an allied blocker prevents a strictly better path', () => {
        const flagCarrier = createPlayer('jv-1', START_COORD, true);
        const alliedBlocker = createPlayer('jv-2', FIRST_STEP_COORD, true);
        const snapshot = createSnapshot([flagCarrier, alliedBlocker]);
        snapshot.mode = GameMode.Ctf;
        flagCarrier.state.carriedFlag = { ...flagCarrier.state.position };
        flagCarrier.state.spawn = { row: 2, col: 0 };
        flagCarrier.state.team = TeamName.TheOlympians;
        alliedBlocker.state.team = TeamName.TheOlympians;
        alliedBlocker.state.active = false;
        const sessionState = createSessionEntry(snapshot, createNarrowFollowGrid());
        sessionState.pendingVirtualTurnPlayerId = flagCarrier.attributes.id;
        sessionState.pendingVirtualTurnDelaySeconds = SAME_TURN_DELAY_SECONDS;

        const callbacks = createCallbacks(snapshot, flagCarrier);
        const engine = new VirtualPlayerEngine(callbacks);

        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        expect(callbacks.movePlayer).toHaveBeenCalledWith(snapshot.id, 'jv-1', SIDE_STEP_COORD, false, expect.anything());
        expect(callbacks.advanceToNextPlayer).not.toHaveBeenCalled();
    });
});

function createCallbacks(snapshot: PartySnapshot, virtualPlayer: PartyPlayer) {
    return {
        advanceToNextPlayer: jest.fn((currentSnapshot: PartySnapshot) => {
            currentSnapshot.turn.currentIndex = (currentSnapshot.turn.currentIndex + 1) % currentSnapshot.turn.order.length;
            return currentSnapshot;
        }),
        executeBuff: jest.fn().mockReturnValue(undefined),
        executeAttack: jest.fn().mockReturnValue(undefined),
        movePlayer: jest.fn((_partyId: string, _playerId: string, newPosition: GridCoord) => {
            virtualPlayer.state.position = { ...newPosition };
            virtualPlayer.state.movementLeft = Math.max(0, virtualPlayer.state.movementLeft - 1);
            return snapshot;
        }),
        reverseDoor: jest.fn().mockReturnValue(undefined),
        resolveCombatRound: jest.fn().mockReturnValue(undefined),
    };
}

function createSessionEntry(snapshot: PartySnapshot, grid: number[][]): SessionEntry {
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
        totalVisitableTiles: 8,
        usedSanctuaries: new Set(),
        visitedTilesByPlayer: new Map(),
    };
}

function createSnapshot(players: PartyPlayer[]): PartySnapshot {
    return {
        sanctuaries: [],
        combat: undefined,
        debugMode: false,
        flag: undefined,
        gameId: 'game-1',
        id: 'party-1',
        mode: GameMode.Classic,
        objects: {
            spawn: [],
            attackSanctuaries: [],
            healthSanctuaries: [],
        },
        players,
        state: SessionState.Started,
        turn: {
            currentIndex: 0,
            order: players.map((player) => player.attributes.id),
            phase: TurnPhase.Turn,
            preTurnRemainingSeconds: 3,
            turnRemainingSeconds: 30,
        },
        visibleSpawns: [],
    };
}

function createPlayer(id: string, position: GridCoord, isVirtual = false): PartyPlayer {
    return {
        attributes: {
            avatar: `${id}.png`,
            dice: { attack: 'd6', defense: 'd4' },
            id,
            initialSpawn: { ...position },
            isVirtual,
            name: id,
            stats: {
                attack: 4,
                defense: 4,
                maxHealth: 6,
                speed: 4,
            },
            virtualProfile: 'aggressive',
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

function createDisconnectedGrid(): number[][] {
    return [
        [0, 0, 0, 0],
        [TILE_WALL_ID, TILE_WALL_ID, TILE_WALL_ID, TILE_WALL_ID],
        [TILE_WALL_ID, TILE_WALL_ID, TILE_WALL_ID, TILE_WALL_ID],
        [0, 0, 0, 0],
    ];
}

function createOpenGrid(): number[][] {
    return Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => 0));
}

function createNarrowFollowGrid(): number[][] {
    const grid = Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => TILE_WALL_ID));
    const openCells = [
        START_COORD,
        FIRST_STEP_COORD,
        { row: 2, col: 0 },
        SIDE_STEP_COORD,
    ];

    for (const cell of openCells) {
        grid[cell.col][cell.row] = 0;
    }

    return grid;
}
