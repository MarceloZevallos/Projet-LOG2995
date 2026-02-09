import { DEFAULT_SPAWN_LIMITS, SPAWN_LIMITS_BY_GRID_SIZE, SpawnLimits } from '@common/spawn-limits';

const STANDARD_GRID_SIZES = Object.keys(SPAWN_LIMITS_BY_GRID_SIZE)
    .map(Number)
    .sort((a, b) => a - b);

const getNearestStandardGridSize = (size: number): number => {
    if (STANDARD_GRID_SIZES.length === 0) return size;

    const [firstStandardSize] = STANDARD_GRID_SIZES;
    return STANDARD_GRID_SIZES.reduce((best, current) => {
        const bestDelta = Math.abs(size - best);
        const currentDelta = Math.abs(size - current);

        if (currentDelta < bestDelta) return current;
        if (currentDelta === bestDelta && current < best) return current;
        return best;
    }, firstStandardSize);
};

export const getSpawnLimitsByGridSize = (size: number): SpawnLimits => {
    const exact = SPAWN_LIMITS_BY_GRID_SIZE[size];
    if (exact) return exact;

    const nearest = getNearestStandardGridSize(size);
    return SPAWN_LIMITS_BY_GRID_SIZE[nearest] ?? DEFAULT_SPAWN_LIMITS;
};
