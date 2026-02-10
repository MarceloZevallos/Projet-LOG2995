export type SpawnLimits = { min: number; max: number };

export const SPAWN_LIMITS_BY_GRID_SIZE: Record<number, SpawnLimits> = {
    10: { min: 1, max: 2 },
    15: { min: 1, max: 4 },
    20: { min: 1, max: 6 },
};

export const DEFAULT_SPAWN_LIMITS: SpawnLimits = SPAWN_LIMITS_BY_GRID_SIZE[10];