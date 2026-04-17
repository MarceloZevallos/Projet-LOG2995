import { GridCoord } from '@common/game';
import { PartyPlayer, PartySnapshot } from '@common/party';
import { PlayerState } from '@common/player';

interface PlayerInput {
    attributes: PartyPlayer['attributes'];
    state: Omit<PlayerState, 'spawn' | 'position'>;
}

interface TileInfo {
    movementCost: number;
    effect: string;
}

export const TILE_BASE_ID = 0;
export const TILE_WATER_ID = 1;
export const TILE_ICE_ID = 2;
export const TILE_WALL_ID = 3;
export const TILE_DOOR_CLOSED_ID = 4;
export const TILE_DOOR_OPENED_ID = 5;
export const PRE_TURN_DURATION_SECONDS = 3;
export const TURN_DURATION_SECONDS = 30;
export const COMBAT_TURN_DURATION_SECONDS = 10;
export const COMBAT_ROUND_ANIMATION_FREEZE_SECONDS = 3;
export const TILE_BLOCKED_MOVEMENT_COST = 999;
export const REQUIRED_VICTORIES_TO_WIN = 3;
export const PERCENT_SCALE = 100;
export const DECIMAL_PRECISION = 10;

export const TILE_INFO_BY_ID = new Map<number, TileInfo>([
    [TILE_BASE_ID, { movementCost: 1, effect: 'Tuile de base' }],
    [TILE_WATER_ID, { movementCost: 2, effect: 'Eau - ralentit le déplacement' }],
    [TILE_ICE_ID, { movementCost: 0, effect: 'Glace - déplacement facilité' }],
    [TILE_WALL_ID, { movementCost: TILE_BLOCKED_MOVEMENT_COST, effect: 'Mur - infranchissable' }],
    [TILE_DOOR_CLOSED_ID, { movementCost: TILE_BLOCKED_MOVEMENT_COST, effect: 'Porte fermée - infranchissable' }],
    [TILE_DOOR_OPENED_ID, { movementCost: 1, effect: 'Porte ouverte' }],
]);

export function createPlayerAtSpawn(player: PlayerInput, spawn: GridCoord): PartyPlayer {
    return {
        attributes: player.attributes,
        state: {
            ...player.state,
            defeats: player.state.defeats ?? 0,
            totalHealthDealt: player.state.totalHealthDealt ?? 0,
            totalHealthLost: player.state.totalHealthLost ?? 0,
            visitedTilesCount: player.state.visitedTilesCount ?? 0,
            visitedTilesPercentage: player.state.visitedTilesPercentage ?? 0,
            spawn: { ...spawn },
            position: { ...spawn },
            abandoned: player.state.abandoned ?? false,
        },
    };
}

export function countVisitableTiles(grid: number[][]): number {
    let visitableTiles = 0;

    for (let col = 0; col < grid.length; col++) {
        const column = grid[col];
        for (let row = 0; row < column.length; row++) {
            if (isPassableTile(grid, row, col)) {
                visitableTiles++;
            }
        }
    }

    return visitableTiles;
}

export function countDoorTiles(grid: number[][]): number {
    let totalDoors = 0;

    for (const column of grid) {
        for (const tile of column) {
            if (tile === TILE_DOOR_CLOSED_ID || tile === TILE_DOOR_OPENED_ID) {
                totalDoors++;
            }
        }
    }

    return totalDoors;
}

export function coordKey(position: GridCoord): string {
    return `${position.row}:${position.col}`;
}

export function calculateVisitedTilesPercentage(visitedTilesCount: number, totalVisitableTiles: number): number {
    if (totalVisitableTiles <= 0) {
        return 0;
    }

    return Math.round((visitedTilesCount / totalVisitableTiles) * PERCENT_SCALE * DECIMAL_PRECISION) / DECIMAL_PRECISION;
}

export function takeRandomSpawn(pool: GridCoord[]): GridCoord | undefined {
    if (!pool.length) return undefined;
    const randomIndex = Math.floor(Math.random() * pool.length);
    const [spawn] = pool.splice(randomIndex, 1);
    return spawn ? { ...spawn } : undefined;
}

export function updateVisibleSpawns(snapshot: PartySnapshot): void {
    snapshot.visibleSpawns = snapshot.players
        .filter((player) => player.state.active && !player.state.abandoned)
        .map((player) => ({ ...player.state.spawn }));
}

export function shuffleInPlace<T>(items: T[]): void {
    for (let index = items.length - 1; index > 0; index--) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [items[index], items[randomIndex]] = [items[randomIndex], items[index]];
    }
}

export function getTileTypeAt(grid: number[][], row: number, col: number): number {
    if (row < 0 || col < 0) return TILE_BLOCKED_MOVEMENT_COST;
    if (!grid || col >= grid.length) return TILE_BLOCKED_MOVEMENT_COST;
    const colData = grid[col];
    if (!colData || row >= colData.length) return TILE_BLOCKED_MOVEMENT_COST;
    const tile = colData[row];
    return typeof tile === 'number' ? tile : TILE_BASE_ID;
}

export function isWithinGridBounds(grid: number[][], row: number, col: number): boolean {
    if (row < 0 || col < 0) return false;
    const colData = grid[col];
    return Array.isArray(colData) && row < colData.length;
}

export function isPassableTile(grid: number[][], row: number, col: number): boolean {
    if (!isWithinGridBounds(grid, row, col)) return false;
    const tileType = getTileTypeAt(grid, row, col);
    if (tileType === TILE_BLOCKED_MOVEMENT_COST) return false;
    const info = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
    if (!info) return false;
    return info.movementCost < TILE_BLOCKED_MOVEMENT_COST;
}

export function isValidMove(player: PartyPlayer, newPosition: GridCoord, grid: number[][]): boolean {
    const currentPosition = player.state.position;
    if (currentPosition.row === newPosition.row && currentPosition.col === newPosition.col) {
        return false;
    }
    if (!isWithinGridBounds(grid, newPosition.row, newPosition.col)) {
        return false;
    }
    const rowDiff = Math.abs(newPosition.row - currentPosition.row);
    const colDiff = Math.abs(newPosition.col - currentPosition.col);

    const isAdjacent = (rowDiff === 1 && colDiff === 0) || (rowDiff === 0 && colDiff === 1);
    if (!isAdjacent) return false;
    if (!isPassableTile(grid, newPosition.row, newPosition.col)) return false;
    const tileType = getTileTypeAt(grid, newPosition.row, newPosition.col);
    const tileInfo = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
    if (!tileInfo || tileInfo.movementCost > player.state.movementLeft) return false;

    return true;
}
