import { SANCTUARY_LIMIT_BY_GRID_SIZE, SPAWN_LIMITS_BY_GRID_SIZE } from '@common/object-limits';
import { getSanctuaryLimitsByGridSize, getSpawnLimitsByGridSize } from './object-limits';

const KNOWN_GRID_SIZE = 20;
const SMALLER_FALLBACK_SIZE = 11;
const LARGER_FALLBACK_SIZE = 18;
const TIED_FALLBACK_SIZE = 12.5;
const SMALL_GRID_SIZE = 10;
const MEDIUM_GRID_SIZE = 15;
const LARGE_GRID_SIZE = 20;

describe('object-limits (client)', () => {
    it('should return exact spawn limits when the grid size is known', () => {
        expect(getSpawnLimitsByGridSize(KNOWN_GRID_SIZE)).toEqual(SPAWN_LIMITS_BY_GRID_SIZE[KNOWN_GRID_SIZE]);
    });

    it('should resolve spawn limits to the nearest larger standard size when it is closer', () => {
        expect(getSpawnLimitsByGridSize(LARGER_FALLBACK_SIZE)).toEqual(SPAWN_LIMITS_BY_GRID_SIZE[LARGE_GRID_SIZE]);
    });

    it('should resolve spawn limits to the nearest smaller standard size on an equal-distance tie', () => {
        expect(getSpawnLimitsByGridSize(TIED_FALLBACK_SIZE)).toEqual(SPAWN_LIMITS_BY_GRID_SIZE[SMALL_GRID_SIZE]);
    });

    it('should resolve sanctuary limits to the nearest standard size', () => {
        expect(getSanctuaryLimitsByGridSize(SMALLER_FALLBACK_SIZE)).toBe(SANCTUARY_LIMIT_BY_GRID_SIZE[SMALL_GRID_SIZE]);
        expect(getSanctuaryLimitsByGridSize(LARGER_FALLBACK_SIZE)).toBe(SANCTUARY_LIMIT_BY_GRID_SIZE[LARGE_GRID_SIZE]);
        expect(getSanctuaryLimitsByGridSize(MEDIUM_GRID_SIZE)).toBe(SANCTUARY_LIMIT_BY_GRID_SIZE[MEDIUM_GRID_SIZE]);
    });
});
