export interface SpawnLimits {
    min: number;
    max: number;
}

const SMALL_SPAWN_LIMITS: SpawnLimits = { min: 2, max: 2 };
const MEDIUM_SPAWN_LIMITS: SpawnLimits = { min: 4, max: 4 };
const LARGE_SPAWN_LIMITS: SpawnLimits = { min: 6, max: 6 };

export const SPAWN_LIMITS_BY_GRID_SIZE: Record<number, SpawnLimits> = {
    10: SMALL_SPAWN_LIMITS,
    15: MEDIUM_SPAWN_LIMITS,
    20: LARGE_SPAWN_LIMITS,
};

export const SANCTUARY_LIMIT_BY_GRID_SIZE: Record<number, number> = {
    10: 1,
    15: 2,
    20: 4,
};

export enum SizeId {
    Small = 10,
    Medium = 15,
    Large = 20,
}
