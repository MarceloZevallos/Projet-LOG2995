import { GridCoord } from '@common/game';
import { PartyPlayer, PartySnapshot, PlayerId } from '@common/party';

export type PlayerInput = Omit<PartyPlayer, 'spawn' | 'position'>;

export interface InteractionState {
    canMove: boolean;
    canAct: boolean;
}

export interface VirtualPlayerStuckState {
    lastObjectiveKey: string | null;
    turnsOnSameTileWithSameObjective: number;
    lastPositionKey: string | null;
    previousPositionKey: string | null;
    recentPositionKeys: string[];
    twoTileOscillationCount: number;
    lastBlockedTileKey: string | null;
    repeatedBlockedTileAttempts: number;
    lastBlockingUnitId: PlayerId | null;
    repeatedBlockingUnitTurns: number;
    recoveryTurnsRemaining: number;
}

export type VirtualSubgoalKind =
    | 'intercept-corridor'
    | 'clear-doorway'
    | 'staging-tile'
    | 'yield-lane'
    | 'hold-exit'
    | 'defend-choke'
    | 'ffa-flank'
    | 'ffa-reset';

export interface VirtualSubgoalState {
    kind: VirtualSubgoalKind;
    objectiveKey: string;
    target: GridCoord | null;
    targetPlayerId?: PlayerId;
    turnsRemaining: number;
    createdAtTurn: number;
}

export interface VirtualRouteCommitmentState {
    objectiveKey: string;
    destinationKey: string;
    turnsRemaining: number;
    boardSignature: string;
}

export interface SessionEntry {
    snapshot: PartySnapshot;
    remainingSpawns: GridCoord[];
    grid: number[][];
    interactionByPlayer: Map<string, InteractionState>;
    visitedTilesByPlayer: Map<PlayerId, Set<string>>;
    totalVisitableTiles: number;
    totalDoorTiles: number;
    manipulatedDoorTiles: Set<string>;
    totalSanctuaries: number;
    usedSanctuaries: Set<string>;
    flagHolderPlayerIds: Set<PlayerId>;
    combatFeedbackCounter: number;
    combatAnimationFreezeSeconds: number;
    pendingCombatRoundAnimationPlayers: Set<PlayerId>;
    pendingVirtualTurnPlayerId: PlayerId | null;
    pendingVirtualTurnDelaySeconds: number | null;
    pendingVirtualCombatDelayByPlayer: Map<PlayerId, number>;
    lastVirtualMoveByPlayerId: Map<PlayerId, GridCoord>;
    virtualStuckStateByPlayerId?: Map<PlayerId, VirtualPlayerStuckState>;
    virtualSubgoalByPlayerId?: Map<PlayerId, VirtualSubgoalState>;
    virtualRouteCommitmentByPlayerId?: Map<PlayerId, VirtualRouteCommitmentState>;
    pendingTileUpdates?: GridCoord[];
}

export interface ReachablePathingState {
    previousCoordByCoord: Map<string, string>;
    travelCostByCoord: Map<string, number>;
}
