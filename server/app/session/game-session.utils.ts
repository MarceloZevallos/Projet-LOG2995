import { GridCoord } from '@common/game';
import { PartyPlayer, PartySnapshot } from '@common/party';
import { PlayerState } from '@common/player';
import { Logger } from '@nestjs/common';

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
export const PRE_TURN_DURATION_SECONDS = 3;
export const TURN_DURATION_SECONDS = 30;
export const COMBAT_TURN_DURATION_SECONDS = 10;
export const COMBAT_ROUND_ANIMATION_FREEZE_SECONDS = 3;
export const TILE_BLOCKED_MOVEMENT_COST = 999;
export const REQUIRED_VICTORIES_TO_WIN = 3;

export const TILE_INFO_BY_ID = new Map<number, TileInfo>([
    [TILE_BASE_ID, { movementCost: 1, effect: 'Tuile de base' }],
    [TILE_WATER_ID, { movementCost: 2, effect: 'Eau - ralentit le deplacement' }],
    [TILE_ICE_ID, { movementCost: 0, effect: 'Glace - deplacement facilite' }],
    [TILE_WALL_ID, { movementCost: TILE_BLOCKED_MOVEMENT_COST, effect: 'Mur - infranchissable' }],
]);

export function createPlayerAtSpawn(player: PlayerInput, spawn: GridCoord): PartyPlayer {
    return {
        attributes: player.attributes,
        state: {
            ...player.state,
            spawn: { ...spawn },
            position: { ...spawn },
            abandoned: player.state.abandoned ?? false,
        },
    };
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
    if (row < 0 || col < 0) return TILE_BASE_ID;
    const colData = grid[col];
    if (!colData) return TILE_BASE_ID;
    const tile = colData[row];
    return typeof tile === 'number' ? tile : TILE_BASE_ID;
}

export function isPassableTile(grid: number[][], row: number, col: number): boolean {
    const tileType = getTileTypeAt(grid, row, col);
    const info = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
    if (!info) return false;
    return info.movementCost < TILE_BLOCKED_MOVEMENT_COST;
}

export function isValidMove(player: PartyPlayer, newPosition: GridCoord, grid: number[][], logger: Logger): boolean {
    const currentPosition = player.state.position;
    logger.log('Testing Validity');
    if (currentPosition.row === newPosition.row && currentPosition.col === newPosition.col) {
        return false;
    }
    const rowDiff = Math.abs(newPosition.row - currentPosition.row);
    const colDiff = Math.abs(newPosition.col - currentPosition.col);

    const isAdjacent = (rowDiff === 1 && colDiff === 0) || (rowDiff === 0 && colDiff === 1);
    if (!isAdjacent) return false;
    logger.log('isAdjacent');
    if (!isPassableTile(grid, newPosition.row, newPosition.col)) return false;
    logger.log('isPassableTile');
    const tileType = getTileTypeAt(grid, newPosition.row, newPosition.col);
    logger.log(tileType);
    const tileInfo = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
    if (!tileInfo || tileInfo.movementCost > player.state.movementLeft) return false;
    logger.log('correct tileInfo');

    return true;
}
