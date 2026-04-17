import { GridCoord } from '@common/game';
import { GameMode, PartyPlayer, PartySnapshot } from '@common/party';
import { VirtualPlayerProfile } from '@common/player';
import { areCardinallyAdjacent } from './app/session/combat-engine.service';
import { ReachablePathingState, SessionEntry } from './app/session/game-session.types';
import { getTileTypeAt, isPassableTile, TILE_ICE_ID } from './app/session/game-session.utils';
import {
    CARDINAL_DIRECTIONS,
    coordKey,
    getDistanceMapToAttackPositions,
    getDistanceMapToOpponentPositions,
    getDistanceMapToTargetPositions,
    getStepDistanceMapToTargetPositions,
    parseCoordKey,
    PathPlanningOptions,
} from './app/session/virtual-player-pathing.utils';
import { getReachableDestinations } from './app/session/virtual-player-engine.navigation.helpers';

export {
    buildPathToDestination,
    findNearestAvailableCoordinate,
    getOccupiedPositions,
    getReachableDestinations,
    getReachablePathing,
    isAvailableCoordinate,
    resolveGuardedSpawnTarget,
} from './app/session/virtual-player-engine.navigation.helpers';

interface DestinationCandidate {
    coord: GridCoord;
    distance: number;
    stepDistance: number;
    travelCost: number;
}

interface DestinationSelectionOptions {
    allowOccupiedTargets: boolean;
    planningOptions?: PathPlanningOptions;
}

export const getVirtualProfile = (player: PartyPlayer): VirtualPlayerProfile =>
    player.attributes.virtualProfile === 'defensive' ? 'defensive' : 'aggressive';

export const isVirtualPlayer = (player: PartyPlayer | undefined): boolean =>
    !!player && (hasVirtualFlag(player) || hasVirtualId(player));

export const getEnemyFlagHolder = (snapshot: PartySnapshot, player: PartyPlayer): PartyPlayer | null =>
    getOpponents(snapshot, player).find((candidate) => !!candidate.state.carriedFlag) ?? null;

export const getAttackTargetsAroundOpponents = (sessionState: SessionEntry, opponents: PartyPlayer[]): GridCoord[] =>
    opponents.flatMap((opponent) =>
        CARDINAL_DIRECTIONS
            .map((direction) => ({
                row: opponent.state.position.row + direction.row,
                col: opponent.state.position.col + direction.col,
            }))
            .filter((coord) => isPassableTile(sessionState.grid, coord.row, coord.col)),
    );

export const isPlayerOnIce = (sessionState: SessionEntry, player: PartyPlayer): boolean =>
    getTileTypeAt(sessionState.grid, player.state.position.row, player.state.position.col) === TILE_ICE_ID;

export const getBeneficialObjectTargets = (snapshot: PartySnapshot, player: PartyPlayer, profile: VirtualPlayerProfile): GridCoord[] => {
    const objects = snapshot.objects;
    if (!objects) return [];

    const targets: GridCoord[] = player.state.health < player.attributes.stats.maxHealth ? [...(objects.healthSanctuaries ?? [])] : [];
    if (profile === 'aggressive') targets.push(...(objects.attackSanctuaries ?? []));
    return targets;
};

export function selectExplorationDestination(
    playerPosition: GridCoord,
    reachablePathing: ReachablePathingState,
): GridCoord | null {
    const startKey = coordKey(playerPosition);
    const reachableDestinations = getReachableDestinations(reachablePathing)
        .filter((coord) => coordKey(coord) !== startKey);
    if (!reachableDestinations.length) return null;

    const [destination] = reachableDestinations.sort((left, right) => {
        const leftCost = reachablePathing.travelCostByCoord.get(coordKey(left)) ?? Number.NEGATIVE_INFINITY;
        const rightCost = reachablePathing.travelCostByCoord.get(coordKey(right)) ?? Number.NEGATIVE_INFINITY;
        return rightCost - leftCost || left.row - right.row || left.col - right.col;
    });

    return destination ?? null;
}

export function selectDestinationTowardTargets(
    sessionState: SessionEntry,
    player: PartyPlayer,
    reachablePathing: ReachablePathingState,
    targets: GridCoord[],
    options: DestinationSelectionOptions,
): GridCoord | null {
    if (!targets.length) return null;
    const { allowOccupiedTargets, planningOptions = {} } = options;

    const distanceByCoord = getDistanceMapToTargetPositions(
        sessionState,
        targets,
        player.attributes.id,
        allowOccupiedTargets,
        planningOptions,
    );
    const stepDistanceByCoord = getStepDistanceMapToTargetPositions(
        sessionState,
        targets,
        player.attributes.id,
        allowOccupiedTargets,
        planningOptions,
    );
    const startKey = coordKey(player.state.position);
    const previousPositionKey = getPreviousPositionKey(sessionState, player);
    const fallbackPreviousCoord = previousPositionKey
        && reachablePathing.travelCostByCoord.has(previousPositionKey)
        ? parseCoordKey(previousPositionKey)
        : null;
    const currentDistance = distanceByCoord.get(startKey) ?? Number.POSITIVE_INFINITY;
    const currentStepDistance = stepDistanceByCoord.get(startKey) ?? Number.POSITIVE_INFINITY;
    const candidates: DestinationCandidate[] = [...reachablePathing.travelCostByCoord.entries()]
        .filter(([encodedCoordKey]) => encodedCoordKey !== startKey && encodedCoordKey !== previousPositionKey)
        .map(([encodedCoordKey]) => {
            const coord = parseCoordKey(encodedCoordKey);
            return {
                coord,
                distance: distanceByCoord.get(encodedCoordKey) ?? Number.POSITIVE_INFINITY,
                travelCost: reachablePathing.travelCostByCoord.get(encodedCoordKey) ?? Number.POSITIVE_INFINITY,
                stepDistance: stepDistanceByCoord.get(encodedCoordKey) ?? Number.POSITIVE_INFINITY,
            };
        })
        .filter((candidate) => Number.isFinite(candidate.distance))
        .sort((left, right) =>
            left.distance - right.distance
            || left.stepDistance - right.stepDistance
            || right.travelCost - left.travelCost
            || left.coord.row - right.coord.row
            || left.coord.col - right.coord.col,
        );

    const bestCandidate = candidates[0];
    if (bestCandidate && isStrictImprovement(bestCandidate, currentDistance, currentStepDistance)) {
        return bestCandidate.coord;
    }

    if (bestCandidate && sessionState.snapshot.mode === GameMode.Ctf) {
        return bestCandidate.coord;
    }

    if (fallbackPreviousCoord && candidates.length === 0) {
        return fallbackPreviousCoord;
    }

    return null;
}

function getPreviousPositionKey(sessionState: SessionEntry, player: PartyPlayer): string | null {
    if (!isPlayerOnIce(sessionState, player)) {
        return null;
    }

    const previousPosition = sessionState.lastVirtualMoveByPlayerId.get(player.attributes.id);
    if (!previousPosition) {
        return null;
    }

    return coordKey(previousPosition);
}

function isStrictImprovement(
    candidate: DestinationCandidate | undefined,
    currentDistance: number,
    currentStepDistance: number,
): boolean {
    if (!candidate) {
        return false;
    }

    return candidate.distance < currentDistance
        || (candidate.distance === currentDistance && candidate.stepDistance < currentStepDistance);
}

export function selectAggressiveDestination(
    sessionState: SessionEntry,
    player: PartyPlayer,
    reachablePathing: ReachablePathingState,
    opponentsOverride?: PartyPlayer[],
    planningOptions: PathPlanningOptions = {},
): GridCoord | null {
    const opponents = opponentsOverride ?? getOpponents(sessionState.snapshot, player);
    if (!opponents.length) return null;

    if (isPlayerOnIce(sessionState, player)) {
        return selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            getAttackTargetsAroundOpponents(sessionState, opponents),
            { allowOccupiedTargets: false, planningOptions },
        );
    }

    const distanceByCoord = getDistanceMapToAttackPositions(sessionState, opponents, player.attributes.id, planningOptions);
    const stepDistanceByCoord = getStepDistanceMapToTargetPositions(
        sessionState,
        opponents.flatMap((opponent) =>
            CARDINAL_DIRECTIONS.map((direction) => ({
                row: opponent.state.position.row + direction.row,
                col: opponent.state.position.col + direction.col,
            })),
        ),
        player.attributes.id,
        false,
        planningOptions,
    );
    const startKey = coordKey(player.state.position);
    const currentDistance = distanceByCoord.get(startKey) ?? Number.POSITIVE_INFINITY;
    const currentStepDistance = stepDistanceByCoord.get(startKey) ?? Number.POSITIVE_INFINITY;
    const candidates = getReachableDestinations(reachablePathing)
        .map((coord) => ({
            coord,
            distance: distanceByCoord.get(coordKey(coord)) ?? Number.POSITIVE_INFINITY,
            travelCost: reachablePathing.travelCostByCoord.get(coordKey(coord)) ?? Number.POSITIVE_INFINITY,
            stepDistance: stepDistanceByCoord.get(coordKey(coord)) ?? Number.POSITIVE_INFINITY,
        }))
        .filter((candidate) => Number.isFinite(candidate.distance))
        .sort((left, right) =>
            left.distance - right.distance
            || left.stepDistance - right.stepDistance
            || right.travelCost - left.travelCost
            || left.coord.row - right.coord.row
            || left.coord.col - right.coord.col,
        );

    const bestCandidate = candidates[0];
    return bestCandidate && (
        bestCandidate.distance < currentDistance
        || (
            bestCandidate.distance === currentDistance
            && bestCandidate.stepDistance < currentStepDistance
        )
    ) ? bestCandidate.coord : null;
}

export function selectDefensiveDestination(
    sessionState: SessionEntry,
    player: PartyPlayer,
    reachablePathing: ReachablePathingState,
    planningOptions: PathPlanningOptions = {},
): GridCoord | null {
    const opponents = getOpponents(sessionState.snapshot, player);
    if (!opponents.length) return null;

    if (isPlayerOnIce(sessionState, player)) {
        return selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            opponents.map((opponent) => opponent.state.position),
            { allowOccupiedTargets: true, planningOptions },
        );
    }

    const distanceByCoord = getDistanceMapToOpponentPositions(sessionState, opponents, player.attributes.id, planningOptions);
    const stepDistanceByCoord = getStepDistanceMapToTargetPositions(
        sessionState,
        opponents.map((opponent) => opponent.state.position),
        player.attributes.id,
        true,
        planningOptions,
    );
    const startKey = coordKey(player.state.position);
    const currentDistance = distanceByCoord.get(startKey) ?? Number.NEGATIVE_INFINITY;
    const currentStepDistance = stepDistanceByCoord.get(startKey) ?? Number.NEGATIVE_INFINITY;
    const candidates = getReachableDestinations(reachablePathing)
        .map((coord) => ({
            coord,
            distance: distanceByCoord.get(coordKey(coord)) ?? Number.NEGATIVE_INFINITY,
            travelCost: reachablePathing.travelCostByCoord.get(coordKey(coord)) ?? Number.POSITIVE_INFINITY,
            stepDistance: stepDistanceByCoord.get(coordKey(coord)) ?? Number.NEGATIVE_INFINITY,
        }))
        .filter((candidate) => Number.isFinite(candidate.distance))
        .sort((left, right) =>
            right.distance - left.distance
            || right.stepDistance - left.stepDistance
            || right.travelCost - left.travelCost
            || left.coord.row - right.coord.row
            || left.coord.col - right.coord.col,
        );

    const bestCandidate = candidates[0];
    return bestCandidate && (
        bestCandidate.distance > currentDistance
        || (
            bestCandidate.distance === currentDistance
            && bestCandidate.stepDistance > currentStepDistance
        )
    ) ? bestCandidate.coord : null;
}

export const getAdjacentOpponents = (snapshot: PartySnapshot, player: PartyPlayer): PartyPlayer[] =>
    getOpponents(snapshot, player)
        .filter((candidate) => areCardinallyAdjacent(player.state.position, candidate.state.position))
        .sort((left, right) => left.state.health - right.state.health || left.attributes.name.localeCompare(right.attributes.name));

export const getOpponents = (snapshot: PartySnapshot, player: PartyPlayer): PartyPlayer[] =>
    snapshot.players.filter((candidate) => isOpponent(snapshot, player, candidate));

function isOpponent(snapshot: PartySnapshot, player: PartyPlayer, candidate: PartyPlayer): boolean {
    if (candidate.attributes.id === player.attributes.id || candidate.state.abandoned) {
        return false;
    }

    if (snapshot.mode !== GameMode.Ctf) {
        return true;
    }

    return !(player.state.team && candidate.state.team && player.state.team === candidate.state.team);
}

function hasVirtualFlag(player: PartyPlayer): boolean {
    return Boolean(player.attributes.isVirtual);
}

function hasVirtualId(player: PartyPlayer): boolean {
    return player.attributes.id.startsWith('jv-');
}
