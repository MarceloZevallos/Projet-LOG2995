import { GridCoord } from '@common/game';
import { PartyPlayer, PartySnapshot } from '@common/party';
import { BuffType, VirtualPlayerProfile } from '@common/player';
import { areCardinallyAdjacent } from './combat-engine.service';
import { SessionEntry } from './game-session.types';
import { getTileTypeAt, isPassableTile, isWithinGridBounds, TILE_DOOR_CLOSED_ID } from './game-session.utils';
import { CARDINAL_DIRECTIONS } from './virtual-player-pathing.utils';

export function getAdjacentBeneficialSanctuaryAnchors(
    snapshot: PartySnapshot,
    player: PartyPlayer,
    profile: VirtualPlayerProfile,
): GridCoord[] {
    const isDamaged = player.state.health < player.attributes.stats.maxHealth;
    const adjacentSanctuaries = snapshot.sanctuaries.filter((sanctuary) =>
        isAdjacentToSanctuaryFootprint(player.state.position, sanctuary.pos),
    );

    const healthTargets = adjacentSanctuaries
        .filter((sanctuary) => sanctuary.type === BuffType.Health && isDamaged)
        .map((sanctuary) => sanctuary.pos);
    const attackTargets = adjacentSanctuaries
        .filter((sanctuary) => sanctuary.type === BuffType.Attack && profile === 'aggressive')
        .map((sanctuary) => sanctuary.pos);

    return [...healthTargets, ...attackTargets];
}

export function getAdjacentClosedDoorTargets(sessionState: SessionEntry, player: PartyPlayer): GridCoord[] {
    return CARDINAL_DIRECTIONS
        .map((direction) => ({
            row: player.state.position.row + direction.row,
            col: player.state.position.col + direction.col,
        }))
        .filter((coord) => isWithinGridBounds(sessionState.grid, coord.row, coord.col))
        .filter((coord) => getTileTypeAt(sessionState.grid, coord.row, coord.col) === TILE_DOOR_CLOSED_ID);
}

export function getClosedDoorApproachTargets(sessionState: SessionEntry): GridCoord[] {
    const targets: GridCoord[] = [];
    const seen = new Set<string>();

    for (let col = 0; col < sessionState.grid.length; col++) {
        const column = sessionState.grid[col];
        for (let row = 0; row < column.length; row++) {
            if (getTileTypeAt(sessionState.grid, row, col) !== TILE_DOOR_CLOSED_ID) continue;

            for (const direction of CARDINAL_DIRECTIONS) {
                const target = { row: row + direction.row, col: col + direction.col };
                const encodedTarget = `${target.row}:${target.col}`;
                if (
                    !isWithinGridBounds(sessionState.grid, target.row, target.col)
                    || seen.has(encodedTarget)
                    || !isPassableDoorApproachTile(sessionState, target)
                ) continue;

                seen.add(encodedTarget);
                targets.push(target);
            }
        }
    }

    return targets;
}

function isAdjacentToSanctuaryFootprint(playerPosition: GridCoord, sanctuaryAnchor: GridCoord): boolean {
    const footprint: GridCoord[] = [
        sanctuaryAnchor,
        { row: sanctuaryAnchor.row + 1, col: sanctuaryAnchor.col },
        { row: sanctuaryAnchor.row, col: sanctuaryAnchor.col + 1 },
        { row: sanctuaryAnchor.row + 1, col: sanctuaryAnchor.col + 1 },
    ];

    return footprint.some((tilePos) => areCardinallyAdjacent(playerPosition, tilePos));
}

function isPassableDoorApproachTile(sessionState: SessionEntry, coord: GridCoord): boolean {
    const tileType = getTileTypeAt(sessionState.grid, coord.row, coord.col);
    if (tileType === TILE_DOOR_CLOSED_ID || !isPassableTile(sessionState.grid, coord.row, coord.col)) return false;

    return !isOnSanctuaryFootprint(sessionState.snapshot, coord);
}

function isOnSanctuaryFootprint(snapshot: PartySnapshot, coord: GridCoord): boolean {
    return snapshot.sanctuaries.some((sanctuary) =>
        coord.row >= sanctuary.pos.row
        && coord.row <= sanctuary.pos.row + 1
        && coord.col >= sanctuary.pos.col
        && coord.col <= sanctuary.pos.col + 1,
    );
}
