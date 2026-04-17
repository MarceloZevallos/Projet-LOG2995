import { GridCoord } from '@common/game';
import { PartyPlayer, PlayerId } from '@common/party';
import { ReachablePathingState, SessionEntry } from './game-session.types';
import { getTileTypeAt, isPassableTile, TILE_BASE_ID, TILE_INFO_BY_ID } from './game-session.utils';
import { CARDINAL_DIRECTIONS, coordKey, parseCoordKey } from './virtual-player-pathing.utils';

interface FrontierNode { coord: GridCoord; cost: number; }

export function resolveGuardedSpawnTarget(
    sessionState: SessionEntry,
    player: PartyPlayer,
    flagHolder: PartyPlayer,
): GridCoord | null {
    const occupied = getOccupiedPositions(sessionState, player.attributes.id);
    const preferredSpawn = flagHolder.state.spawn;
    if (isAvailableCoordinate(sessionState, preferredSpawn, occupied)) {
        return preferredSpawn;
    }

    return findNearestAvailableCoordinate(sessionState, preferredSpawn, occupied);
}

export const getOccupiedPositions = (sessionState: SessionEntry, playerId: PlayerId): Set<string> =>
    new Set(
        sessionState.snapshot.players
            .filter((currentPlayer) => currentPlayer.attributes.id !== playerId && !currentPlayer.state.abandoned)
            .map((currentPlayer) => coordKey(currentPlayer.state.position)),
    );

export const isAvailableCoordinate = (sessionState: SessionEntry, coord: GridCoord, occupied: Set<string>): boolean =>
    isPassableTile(sessionState.grid, coord.row, coord.col)
    && !occupied.has(coordKey(coord))
    && !isOnSanctuaryFootprint(sessionState, coord);

export function findNearestAvailableCoordinate(
    sessionState: SessionEntry,
    start: GridCoord,
    occupied: Set<string>,
): GridCoord | null {
    const startKey = coordKey(start);
    const queue: GridCoord[] = [{ ...start }];
    const visited = new Set<string>([startKey]);

    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) break;

        if (isAvailableCoordinate(sessionState, current, occupied)) {
            return current;
        }

        for (const direction of CARDINAL_DIRECTIONS) {
            const next = {
                row: current.row + direction.row,
                col: current.col + direction.col,
            };
            const nextKey = coordKey(next);
            if (visited.has(nextKey)) continue;
            visited.add(nextKey);
            queue.push(next);
        }
    }

    return null;
}

export function getReachablePathing(sessionState: SessionEntry, player: PartyPlayer): ReachablePathingState {
    if (player.state.movementLeft <= 0) {
        return {
            previousCoordByCoord: new Map<string, string>(),
            travelCostByCoord: new Map<string, number>([[coordKey(player.state.position), 0]]),
        };
    }

    const occupiedPositions = getOccupiedPositions(sessionState, player.attributes.id);
    const start = { ...player.state.position };
    const startKey = coordKey(start);
    const bestCostByCoord = new Map<string, number>([[startKey, 0]]);
    const previousCoordByCoord = new Map<string, string>();
    const frontier: FrontierNode[] = [{ coord: start, cost: 0 }];

    while (frontier.length > 0) {
        frontier.sort((left, right) => left.cost - right.cost);
        const current = frontier.shift();
        if (!current) break;

        const currentKey = coordKey(current.coord);
        if (current.cost > (bestCostByCoord.get(currentKey) ?? Number.POSITIVE_INFINITY)) {
            continue;
        }

        for (const direction of CARDINAL_DIRECTIONS) {
            const nextCoord = {
                row: current.coord.row + direction.row,
                col: current.coord.col + direction.col,
            };
            const nextKey = coordKey(nextCoord);

            if (
                occupiedPositions.has(nextKey)
                || !isPassableTile(sessionState.grid, nextCoord.row, nextCoord.col)
                || isOnSanctuaryFootprint(sessionState, nextCoord)
            ) {
                continue;
            }

            const tileType = getTileTypeAt(sessionState.grid, nextCoord.row, nextCoord.col);
            const tileInfo = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
            if (!tileInfo) continue;

            const nextCost = current.cost + tileInfo.movementCost;
            const previousCost = bestCostByCoord.get(nextKey) ?? Number.POSITIVE_INFINITY;
            if (nextCost > player.state.movementLeft || nextCost >= previousCost) {
                continue;
            }

            bestCostByCoord.set(nextKey, nextCost);
            previousCoordByCoord.set(nextKey, currentKey);
            frontier.push({ coord: nextCoord, cost: nextCost });
        }
    }

    return {
        previousCoordByCoord,
        travelCostByCoord: bestCostByCoord,
    };
}

export const getReachableDestinations = (pathing: ReachablePathingState): GridCoord[] =>
    [...pathing.travelCostByCoord.entries()]
        .filter(([encodedCoordKey]) => pathing.previousCoordByCoord.has(encodedCoordKey))
        .map(([encodedCoordKey]) => parseCoordKey(encodedCoordKey));

export function buildPathToDestination(destination: GridCoord, pathing: ReachablePathingState): GridCoord[] {
    const path: GridCoord[] = [];
    let currentKey = coordKey(destination);

    while (pathing.previousCoordByCoord.has(currentKey)) {
        path.push(parseCoordKey(currentKey));
        currentKey = pathing.previousCoordByCoord.get(currentKey) ?? '';
    }

    path.reverse();
    return path;
}

function isOnSanctuaryFootprint(sessionState: SessionEntry, coord: GridCoord): boolean {
    return sessionState.snapshot.sanctuaries.some((sanctuary) =>
        coord.row >= sanctuary.pos.row
        && coord.row <= sanctuary.pos.row + 1
        && coord.col >= sanctuary.pos.col
        && coord.col <= sanctuary.pos.col + 1,
    );
}
