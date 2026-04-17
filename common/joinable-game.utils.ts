import { JoinableGame } from './joinable-game';
import { SizeId, SPAWN_LIMITS_BY_GRID_SIZE } from './object-limits';
import { getSpawnLimitsByGridSize } from './object-limits.utils';

const DEFAULT_GRID_SIZE = SizeId.Small;

export function getJoinableGameMaxPlayers(joinableGame: JoinableGame): number {
    const gridSize = resolveJoinableGameGridSize(joinableGame);
    return getSpawnLimitsByGridSize(gridSize).max;
}

export function getJoinableGamePlayerCount(joinableGame: JoinableGame): number {
    return joinableGame.currentPlayers ?? joinableGame.playerSocketIds?.length ?? 0;
}

export function isJoinableGameFull(joinableGame: JoinableGame): boolean {
    const playerCount = getJoinableGamePlayerCount(joinableGame);
    return playerCount >= getJoinableGameMaxPlayers(joinableGame);
}

function resolveJoinableGameGridSize(joinableGame: JoinableGame): number {
    const gameSize = normalizeSizeValue(joinableGame.game?.size);
    if (gameSize !== undefined && SPAWN_LIMITS_BY_GRID_SIZE[gameSize]) return gameSize;

    const gridSize = normalizeSizeValue(joinableGame.game?.grid?.length);
    if (gridSize !== undefined && SPAWN_LIMITS_BY_GRID_SIZE[gridSize]) return gridSize;

    if (gameSize !== undefined) return gameSize;
    if (gridSize !== undefined) return gridSize;

    const knownSizes = Object.keys(SPAWN_LIMITS_BY_GRID_SIZE)
        .map(Number)
        .filter(Number.isFinite)
        .sort((first, second) => first - second);
    return knownSizes[0] ?? DEFAULT_GRID_SIZE;
}

function normalizeSizeValue(value: unknown): number | undefined {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        return Math.round(value);
    }
    if (typeof value === 'string') {
        const parsed = Number(value);
        if (Number.isFinite(parsed) && parsed > 0) {
            return Math.round(parsed);
        }
    }
    return undefined;
}
