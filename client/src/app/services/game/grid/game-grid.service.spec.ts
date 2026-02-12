import { TestBed } from '@angular/core/testing';
import { GameState } from '@app/interfaces/game-state';
import { GameGridService } from '@app/services/game/grid/game-grid.service';
import { SPAWN_LIMITS_BY_GRID_SIZE } from '@common/spawn-limits';
const LIMIT = 10;
const BIG_SIZE = 3;
describe('GameGridService', () => {
    let service: GameGridService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(GameGridService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('initializeGrid should create a terrain grid and set spawn limits', () => {
        const size = 10;

        service.initializeGrid(size);
        const state = service.getGameState();

        expect(state).toBeTruthy();
        expect(state?.grid.size).toBe(size);
        expect(state?.grid.cells.length).toBe(size);
        expect(state?.grid.cells[0].length).toBe(size);
        expect(state?.selectedTool).toBe('terrain');
        expect(state?.spawnCount).toBe(0);
        expect(state?.maxSpawns).toBe(SPAWN_LIMITS_BY_GRID_SIZE[size].max);
        expect(state?.grid.cells[0][0].type).toBe('terrain');
        expect(state?.grid.cells[0][0].object).toBeUndefined();
        expect(state?.grid.cells[size - 1][size - 1].type).toBe('terrain');
    });

    it('placeObject should respect terrain requirement and spawn limits', () => {
        service.initializeGrid(LIMIT);

        service.placeTile(0, 0, 'wall');
        expect(service.placeObject(0, 0)).toBeFalse();

        expect(service.placeObject(1, 1)).toBeTrue();
        expect(service.placeObject(2, 2)).toBeTrue();
        expect(service.placeObject(BIG_SIZE, BIG_SIZE)).toBeFalse();

        const state = service.getGameState();
        expect(state?.spawnCount).toBe(SPAWN_LIMITS_BY_GRID_SIZE[LIMIT].max);
        expect(state?.grid.cells[3][3].object).toBeUndefined();
    });

    it('placeTile should remove spawn and decrement count when placing a wall', () => {
        service.initializeGrid(LIMIT);
        expect(service.placeObject(1, 1)).toBeTrue();

        service.placeTile(1, 1, 'wall');

        const state = service.getGameState();
        const tile = state?.grid.cells[1][1];
        expect(tile?.type).toBe('wall');
        expect(tile?.object).toBeUndefined();
        expect(state?.spawnCount).toBe(0);
    });

    it('removeObject should clear spawn and decrement count', () => {
        service.initializeGrid(LIMIT);
        expect(service.placeObject(0, 0)).toBeTrue();

        service.removeObject(0, 0);

        const state = service.getGameState();
        expect(state?.grid.cells[0][0].object).toBeUndefined();
        expect(state?.spawnCount).toBe(0);
    });

    it('setSelectedTool should update the selected tool', () => {
        service.initializeGrid(LIMIT);

        service.setSelectedTool('wall');

        expect(service.getGameState()?.selectedTool).toBe('wall');
    });

    it('resetGrid should rebuild the grid with the same size and clear spawns', () => {
        service.initializeGrid(LIMIT);
        expect(service.placeObject(0, 0)).toBeTrue();
        service.placeTile(1, 1, 'wall');

        service.resetGrid();

        const state = service.getGameState();
        expect(state?.grid.size).toBe(LIMIT);
        expect(state?.spawnCount).toBe(0);
        expect(state?.grid.cells[1][1].type).toBe('terrain');
        expect(state?.grid.cells[1][1].object).toBeUndefined();
    });

    it('loadState should clone grid cells to avoid external mutations', () => {
        const state: GameState = {
            grid: {
                size: 2,
                cells: [
                    [{ type: 'terrain' }, { type: 'wall' }],
                    [{ type: 'terrain', object: 'spawn' }, { type: 'terrain' }],
                ],
            },
            selectedTool: 'spawn',
            spawnCount: 1,
            maxSpawns: 2,
        };

        service.loadState(state);

        state.grid.cells[0][0].type = 'wall';
        const loadedState = service.getGameState();

        expect(loadedState?.grid.cells[0][0].type).toBe('terrain');
        expect(loadedState?.grid.cells[0][0]).not.toBe(state.grid.cells[0][0]);
    });
});
