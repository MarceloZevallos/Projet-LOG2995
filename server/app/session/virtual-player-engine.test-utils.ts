import { GridCoord } from '@common/game';
import { CombatPosture, CombatState, GameMode, PartyPlayer, PartySnapshot, SessionState, TurnPhase } from '@common/party';
import { SessionEntry } from './game-session.types';

const PRE_TURN_SECONDS = 3;
const SMALL_GRID_SIZE = 3;

export function createCallbacks() {
    return {
        advanceToNextPlayer: jest.fn((snapshot: PartySnapshot) => snapshot),
        executeBuff: jest.fn().mockReturnValue(undefined),
        executeAttack: jest.fn().mockReturnValue(undefined),
        movePlayer: jest.fn().mockReturnValue(undefined),
        reverseDoor: jest.fn().mockReturnValue(undefined),
        resolveCombatRound: jest.fn().mockReturnValue(undefined),
    };
}

export function createSessionEntry(snapshot: PartySnapshot): SessionEntry {
    return {
        combatAnimationFreezeSeconds: 0,
        combatFeedbackCounter: 0,
        flagHolderPlayerIds: new Set(),
        grid: createGrid(SMALL_GRID_SIZE),
        interactionByPlayer: new Map(),
        manipulatedDoorTiles: new Set(),
        pendingCombatRoundAnimationPlayers: new Set(),
        pendingVirtualCombatDelayByPlayer: new Map(),
        pendingVirtualTurnDelaySeconds: null,
        pendingVirtualTurnPlayerId: null,
        lastVirtualMoveByPlayerId: new Map(),
        virtualStuckStateByPlayerId: new Map(),
        remainingSpawns: [],
        snapshot,
        totalDoorTiles: 0,
        totalSanctuaries: 0,
        totalVisitableTiles: 9,
        usedSanctuaries: new Set(),
        visitedTilesByPlayer: new Map(),
    };
}

export function createSnapshot(options: {
    players: PartyPlayer[];
    combat?: CombatState;
}): PartySnapshot {
    return {
        sanctuaries: [],
        combat: options.combat,
        debugMode: false,
        flag: undefined,
        gameId: 'game-1',
        id: 'party-1',
        mode: GameMode.Classic,
        players: options.players,
        state: SessionState.Started,
        turn: {
            currentIndex: 0,
            order: options.players.map((player) => player.attributes.id),
            phase: TurnPhase.Turn,
            preTurnRemainingSeconds: PRE_TURN_SECONDS,
            turnRemainingSeconds: 30,
        },
        visibleSpawns: [],
    };
}

export function createCombatState(playerOneId: string, playerTwoId: string): CombatState {
    return {
        choices: {
            p1Submitted: false,
            p2Submitted: false,
        },
        combatTurn: 1,
        initiatorId: playerOneId,
        p1Id: playerOneId,
        p2Id: playerTwoId,
        posture: {
            p1: CombatPosture.None,
            p2: CombatPosture.None,
        },
        remainingSeconds: 10,
    };
}

export function createPlayer(
    id: string,
    position: GridCoord,
    options: {
        isVirtual?: boolean;
        virtualProfile?: 'aggressive' | 'defensive';
    } = {},
): PartyPlayer {
    return {
        attributes: {
            avatar: `${id}.png`,
            dice: { attack: 'd6', defense: 'd4' },
            id,
            initialSpawn: { ...position },
            isVirtual: options.isVirtual,
            name: id,
            stats: {
                attack: 4,
                defense: 4,
                maxHealth: 6,
                speed: 4,
            },
            virtualProfile: options.virtualProfile,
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

export function createGrid(size: number): number[][] {
    return Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
}
