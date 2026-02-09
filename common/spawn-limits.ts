export type SpawnLimits = { min: number; max: number };

export const SPAWN_LIMITS_BY_GRID_SIZE: Record<number, SpawnLimits> = {
    10: { min: 2, max: 2 },
    15: { min: 4, max: 4 },
    20: { min: 6, max: 6 },
};

export const DEFAULT_SPAWN_LIMITS: SpawnLimits = { min: 2, max: 4 };
