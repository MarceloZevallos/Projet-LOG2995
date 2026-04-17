import { GridCoord } from '@common/game';
import { GameMode, PartyPlayer, PartySnapshot } from '@common/party';
import { SessionEntry } from './game-session.types';
import { getTileTypeAt, isPassableTile, TILE_BASE_ID, TILE_DOOR_CLOSED_ID, TILE_INFO_BY_ID } from './game-session.utils';

interface DistanceMapBuildContext {
    occupiedRelationByCoordKey: Map<string, OccupiedRelation>;
    planningOptions: NormalizedPathPlanningOptions;
    sessionState: SessionEntry;
}

export interface PathPlanningOptions {
    allowSoftAlliedBlockers?: boolean;
    allyBlockerPenalty?: number;
    reservedTilePenalty?: number;
    reservedTileKeys?: Set<string>;
    attackableEnemyTileKeys?: Set<string>;
    congestionCostByCoord?: Map<string, number>;
}

interface NormalizedPathPlanningOptions {
    allowSoftAlliedBlockers: boolean;
    allyBlockerPenalty: number;
    reservedTilePenalty: number;
    reservedTileKeys: Set<string>;
    attackableEnemyTileKeys: Set<string>;
    congestionCostByCoord: Map<string, number>;
}

const CARDINAL_DIRECTIONS: GridCoord[] = [
    { row: -1, col: 0 },
    { row: 1, col: 0 },
    { row: 0, col: -1 },
    { row: 0, col: 1 },
];
const CLOSED_DOOR_HEURISTIC_COST = 1;
const DEFAULT_ALLY_BLOCKER_PENALTY = 3;
const DEFAULT_RESERVED_TILE_PENALTY = 6;
type OccupiedRelation = 'ally' | 'enemy';

export function coordKey(coord: GridCoord): string {
    return `${coord.row}:${coord.col}`;
}

export function parseCoordKey(encodedCoordKey: string): GridCoord {
    const [row, col] = encodedCoordKey.split(':').map(Number);
    return { row, col };
}

export function getDistanceMapToAttackPositions(
    sessionState: SessionEntry,
    opponents: PartyPlayer[],
    playerId: string,
    planningOptions: PathPlanningOptions = {},
): Map<string, number> {
    const occupiedRelationByCoordKey = getOccupiedRelationByCoordKey(sessionState, playerId);
    const targetPositions = opponents.flatMap((opponent) =>
        CARDINAL_DIRECTIONS
            .map((direction) => ({
                row: opponent.state.position.row + direction.row,
                col: opponent.state.position.col + direction.col,
            }))
            .filter((coord) => {
                const relation = occupiedRelationByCoordKey.get(coordKey(coord));
                return relation !== 'enemy'
                    && isHeuristicTraversableTile(sessionState, coord)
                    && !isOnSanctuaryFootprint(sessionState, coord);
            }),
    );

    return buildDistanceMap(
        sessionState,
        targetPositions,
        occupiedRelationByCoordKey,
        false,
        planningOptions,
    );
}

export function getDistanceMapToOpponentPositions(
    sessionState: SessionEntry,
    opponents: PartyPlayer[],
    playerId: string,
    planningOptions: PathPlanningOptions = {},
): Map<string, number> {
    return buildDistanceMap(
        sessionState,
        opponents.map((opponent) => opponent.state.position),
        getOccupiedRelationByCoordKey(sessionState, playerId),
        true,
        planningOptions,
    );
}

export function getDistanceMapToTargetPositions(
    sessionState: SessionEntry,
    targets: GridCoord[],
    playerId: string,
    allowOccupiedTargets = false,
    planningOptions: PathPlanningOptions = {},
): Map<string, number> {
    return buildDistanceMap(
        sessionState,
        targets,
        getOccupiedRelationByCoordKey(sessionState, playerId),
        allowOccupiedTargets,
        planningOptions,
    );
}

export function getStepDistanceMapToTargetPositions(
    sessionState: SessionEntry,
    targets: GridCoord[],
    playerId: string,
    allowOccupiedTargets = false,
    planningOptions: PathPlanningOptions = {},
): Map<string, number> {
    return buildStepDistanceMap(
        sessionState,
        targets,
        getOccupiedRelationByCoordKey(sessionState, playerId),
        allowOccupiedTargets,
        planningOptions,
    );
}

export { CARDINAL_DIRECTIONS };

function getOccupiedRelationByCoordKey(
    sessionState: SessionEntry,
    playerId: string,
): Map<string, OccupiedRelation> {
    const currentPlayer = sessionState.snapshot.players.find((player) => player.attributes.id === playerId);
    const occupiedRelationByCoordKey = new Map<string, OccupiedRelation>();

    for (const player of sessionState.snapshot.players) {
        if (player.attributes.id === playerId || player.state.abandoned) {
            continue;
        }

        const relation: OccupiedRelation = areTeammatesInCtf(sessionState.snapshot, currentPlayer, player) ? 'ally' : 'enemy';
        occupiedRelationByCoordKey.set(coordKey(player.state.position), relation);
    }

    return occupiedRelationByCoordKey;
}

function areTeammatesInCtf(
    snapshot: PartySnapshot,
    currentPlayer: PartyPlayer | undefined,
    candidate: PartyPlayer,
): boolean {
    if (snapshot.mode !== GameMode.Ctf) {
        return false;
    }

    return !!currentPlayer?.state.team && !!candidate.state.team && currentPlayer.state.team === candidate.state.team;
}

function buildDistanceMap(
    sessionState: SessionEntry,
    sourceCoords: GridCoord[],
    occupiedRelationByCoordKey: Map<string, OccupiedRelation>,
    allowOccupiedSources = false,
    planningOptions: PathPlanningOptions = {},
): Map<string, number> {
    const bestCostByCoord = new Map<string, number>();
    const frontier: { coord: GridCoord; cost: number }[] = [];
    const context: DistanceMapBuildContext = {
        occupiedRelationByCoordKey,
        planningOptions: normalizePathPlanningOptions(planningOptions),
        sessionState,
    };

    for (const sourceCoord of sourceCoords) {
        seedDistanceMapSource(bestCostByCoord, frontier, sourceCoord, context, allowOccupiedSources);
    }

    while (frontier.length > 0) {
        frontier.sort((left, right) => left.cost - right.cost);
        const current = frontier.shift();
        if (!current) break;

        const currentKey = coordKey(current.coord);
        if (current.cost > (bestCostByCoord.get(currentKey) ?? Number.POSITIVE_INFINITY)) {
            continue;
        }

        for (const direction of CARDINAL_DIRECTIONS) {
            updateDistanceMapNeighbor(bestCostByCoord, frontier, current, direction, context);
        }
    }

    return bestCostByCoord;
}

function buildStepDistanceMap(
    sessionState: SessionEntry,
    sourceCoords: GridCoord[],
    occupiedRelationByCoordKey: Map<string, OccupiedRelation>,
    allowOccupiedSources = false,
    planningOptions: PathPlanningOptions = {},
): Map<string, number> {
    const bestStepCountByCoord = new Map<string, number>();
    const frontier: { coord: GridCoord; cost: number }[] = [];
    const context: DistanceMapBuildContext = {
        occupiedRelationByCoordKey,
        planningOptions: normalizePathPlanningOptions(planningOptions),
        sessionState,
    };

    for (const sourceCoord of sourceCoords) {
        seedDistanceMapSource(bestStepCountByCoord, frontier, sourceCoord, context, allowOccupiedSources);
    }

    while (frontier.length > 0) {
        frontier.sort((left, right) => left.cost - right.cost);
        const current = frontier.shift();
        if (!current) break;

        const currentKey = coordKey(current.coord);
        if (current.cost > (bestStepCountByCoord.get(currentKey) ?? Number.POSITIVE_INFINITY)) {
            continue;
        }

        for (const direction of CARDINAL_DIRECTIONS) {
            updateStepDistanceMapNeighbor(bestStepCountByCoord, frontier, current, direction, context);
        }
    }

    return bestStepCountByCoord;
}

function seedDistanceMapSource(
    bestCostByCoord: Map<string, number>,
    frontier: { coord: GridCoord; cost: number }[],
    sourceCoord: GridCoord,
    context: DistanceMapBuildContext,
    allowOccupiedSources: boolean,
): void {
    const sourceKey = coordKey(sourceCoord);
    const isUnavailableSource = !allowOccupiedSources
        && (
            isBlockedByOccupiedRelation(sourceKey, context)
            || !isHeuristicTraversableTile(context.sessionState, sourceCoord)
            || isOnSanctuaryFootprint(context.sessionState, sourceCoord)
        );

    const sourceCost = getPlanningPenaltyForCoord(sourceKey, context);
    const previousCost = bestCostByCoord.get(sourceKey) ?? Number.POSITIVE_INFINITY;
    if (isUnavailableSource || sourceCost >= previousCost) {
        return;
    }

    bestCostByCoord.set(sourceKey, sourceCost);
    frontier.push({ coord: sourceCoord, cost: sourceCost });
}

function updateDistanceMapNeighbor(
    bestCostByCoord: Map<string, number>,
    frontier: { coord: GridCoord; cost: number }[],
    current: { coord: GridCoord; cost: number },
    direction: GridCoord,
    context: DistanceMapBuildContext,
): void {
    const nextCoord = {
        row: current.coord.row + direction.row,
        col: current.coord.col + direction.col,
    };
    const nextKey = coordKey(nextCoord);
    if (
        isBlockedByOccupiedRelation(nextKey, context)
        || !isHeuristicTraversableTile(context.sessionState, nextCoord)
        || isOnSanctuaryFootprint(context.sessionState, nextCoord)
    ) {
        return;
    }

    const tileType = getTileTypeAt(context.sessionState.grid, nextCoord.row, nextCoord.col);
    const tileInfo = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
    if (!tileInfo) {
        return;
    }

    const movementCost = tileType === TILE_DOOR_CLOSED_ID ? CLOSED_DOOR_HEURISTIC_COST : tileInfo.movementCost;
    const nextCost = current.cost + movementCost + getPlanningPenaltyForCoord(nextKey, context);
    const previousCost = bestCostByCoord.get(nextKey) ?? Number.POSITIVE_INFINITY;
    if (nextCost >= previousCost) {
        return;
    }

    bestCostByCoord.set(nextKey, nextCost);
    frontier.push({ coord: nextCoord, cost: nextCost });
}

function updateStepDistanceMapNeighbor(
    bestStepCountByCoord: Map<string, number>,
    frontier: { coord: GridCoord; cost: number }[],
    current: { coord: GridCoord; cost: number },
    direction: GridCoord,
    context: DistanceMapBuildContext,
): void {
    const nextCoord = {
        row: current.coord.row + direction.row,
        col: current.coord.col + direction.col,
    };
    const nextKey = coordKey(nextCoord);
    if (
        isBlockedByOccupiedRelation(nextKey, context)
        || !isHeuristicTraversableTile(context.sessionState, nextCoord)
        || isOnSanctuaryFootprint(context.sessionState, nextCoord)
    ) {
        return;
    }

    const nextCost = current.cost + 1 + getPlanningPenaltyForCoord(nextKey, context);
    const previousCost = bestStepCountByCoord.get(nextKey) ?? Number.POSITIVE_INFINITY;
    if (nextCost >= previousCost) {
        return;
    }

    bestStepCountByCoord.set(nextKey, nextCost);
    frontier.push({ coord: nextCoord, cost: nextCost });
}

function isOnSanctuaryFootprint(sessionState: SessionEntry, coord: GridCoord): boolean {
    return sessionState.snapshot.sanctuaries.some((sanctuary) =>
        coord.row >= sanctuary.pos.row
        && coord.row <= sanctuary.pos.row + 1
        && coord.col >= sanctuary.pos.col
        && coord.col <= sanctuary.pos.col + 1,
    );
}

function isHeuristicTraversableTile(sessionState: SessionEntry, coord: GridCoord): boolean {
    const tileType = getTileTypeAt(sessionState.grid, coord.row, coord.col);
    if (tileType === TILE_DOOR_CLOSED_ID) {
        return true;
    }

    return isPassableTile(sessionState.grid, coord.row, coord.col);
}

function isBlockedByOccupiedRelation(coordKeyValue: string, context: DistanceMapBuildContext): boolean {
    const relation = context.occupiedRelationByCoordKey.get(coordKeyValue);
    if (!relation) {
        return false;
    }
    if (relation === 'enemy') {
        return !context.planningOptions.attackableEnemyTileKeys.has(coordKeyValue);
    }
    return !context.planningOptions.allowSoftAlliedBlockers;
}

function getPlanningPenaltyForCoord(coordKeyValue: string, context: DistanceMapBuildContext): number {
    let penalty = 0;

    const relation = context.occupiedRelationByCoordKey.get(coordKeyValue);
    if (relation === 'ally' && context.planningOptions.allowSoftAlliedBlockers) {
        penalty += context.planningOptions.allyBlockerPenalty;
    }
    if (context.planningOptions.reservedTileKeys.has(coordKeyValue)) {
        penalty += context.planningOptions.reservedTilePenalty;
    }
    penalty += context.planningOptions.congestionCostByCoord.get(coordKeyValue) ?? 0;

    return penalty;
}

function normalizePathPlanningOptions(options: PathPlanningOptions): NormalizedPathPlanningOptions {
    return {
        allowSoftAlliedBlockers: options.allowSoftAlliedBlockers ?? true,
        allyBlockerPenalty: Math.max(0, options.allyBlockerPenalty ?? DEFAULT_ALLY_BLOCKER_PENALTY),
        reservedTilePenalty: Math.max(0, options.reservedTilePenalty ?? DEFAULT_RESERVED_TILE_PENALTY),
        reservedTileKeys: options.reservedTileKeys ?? new Set<string>(),
        attackableEnemyTileKeys: options.attackableEnemyTileKeys ?? new Set<string>(),
        congestionCostByCoord: options.congestionCostByCoord ?? new Map<string, number>(),
    };
}
