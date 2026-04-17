import { GridVerifier, validateTerrainCoverage } from './grid.verifier';

const WALL_TILE = 3;
const DOOR_CLOSED_TILE = 4;
const GRID_SIZE = 10;

describe('grid.verifier', () => {
    it('validateTerrainCoverage should accept a grid with exactly 50% terrain', () => {
        const result = validateTerrainCoverage([
            [0, 0],
            [WALL_TILE, WALL_TILE],
        ]);

        expect(result).toEqual({
            ok: true,
            coverage: 0.5,
        });
    });

    it('validateTerrainCoverage should reject a grid below 50% terrain', () => {
        const result = validateTerrainCoverage([
            [0, WALL_TILE],
            [WALL_TILE, WALL_TILE],
        ]);

        expect(result).toEqual({
            ok: false,
            coverage: 0.25,
        });
    });

    it('verify should reject a door placed on the edge of the grid', () => {
        const verifier = new GridVerifier();
        const grid = Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => 0));
        grid[1][0] = DOOR_CLOSED_TILE;

        const reasons = verifier.verify(grid, {
            spawn: [{ row: 1, col: 1 }, { row: 2, col: 2 }],
            attackSanctuaries: [],
            healthSanctuaries: [],
        });

        expect(reasons.some((reason) => reason.code === 'door_invalid')).toBe(true);
    });

    it('verify should reject a spawn placed on a non-terrain tile', () => {
        const verifier = new GridVerifier();
        const grid = Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => 0));
        grid[1][1] = WALL_TILE;

        const reasons = verifier.verify(grid, {
            spawn: [{ row: 1, col: 1 }, { row: 2, col: 2 }],
            attackSanctuaries: [],
            healthSanctuaries: [],
        });

        expect(reasons.some((reason) => reason.code === 'spawn_on_wall')).toBe(true);
    });
});
