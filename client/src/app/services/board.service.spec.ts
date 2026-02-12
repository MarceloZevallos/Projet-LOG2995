import { TestBed } from '@angular/core/testing';
import { Cell } from '@app/classes/cell';
import { Grid, SIZES } from '@app/classes/grid';
import { TERRAIN } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { BoardService } from '@app/services/board.service';

describe('BoardService', () => {
    let service: BoardService;

    const SMALL_SIZE_ID = SIZES.get('Small') ?? 0;
    const GRID_INDEX_THREE = 3;
    const TILE_ID_WALL = 3;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(BoardService);
    });

    const createBoard = (): Board => ({
        name: 'Board',
        description: 'Desc',
        size: 'Small',
        mode: 'classic',
        grid: new Grid('Small'),
    });

    const setTexture = (grid: Grid, x: number, y: number, texture: string) => {
        grid.cells[y][x].updateTexture(texture);
    };

    const setSpawn = (grid: Grid, x: number, y: number) => {
        grid.cells[y][x].object = { texture: SPAWN } as unknown as Cell['object'];
    };

    it('createBoard should use the current config', () => {
        const board = service.createBoard();
        const expectedSize = SIZES.get('Small') ?? 0;

        expect(board.size).toBe('Small');
        expect(board.mode).toBe('classic');
        expect(board.grid.cells.length).toBe(expectedSize);
    });

    it('setConfig should update config and sessionStorage', () => {
        const spy = spyOn(sessionStorage, 'setItem');

        service.setConfig('ctf', 'Medium');

        expect(service.config.mode).toBe('ctf');
        expect(service.config.size).toBe('Medium');
        expect(spy).toHaveBeenCalledWith('mode', 'ctf');
        expect(spy).toHaveBeenCalledWith('size', 'Medium');
    });

    it('getCellLine should return a line of cells to then use', () => {
        const grid = new Grid('Small');
        const line = service.getCellLine(grid, grid.cells[0][0], grid.cells[2][2]);

        expect(line.length).toBeGreaterThan(0);
        expect(line[0]).toBe(grid.cells[0][0]);
        expect(line[line.length - 1]).toBe(grid.cells[2][2]);
    });

    it('getCellLine should return  current cell when last cell is null', () => {
        const grid = new Grid('Small');
        const line = service.getCellLine(grid, null as unknown as Cell, grid.cells[1][1]);

        expect(line).toEqual([grid.cells[1][1]]);
    });

    it('wallCount and terrainCount should count correctly', () => {
        const grid = new Grid('Small');
        setTexture(grid, 0, 0, 'wall');
        setTexture(grid, 1, 0, 'water');

        expect(service.wallCount(grid)).toBe(1);
        expect(service.terrainCount(grid)).toBe(grid.cells.length * grid.cells.length - 1);
        expect(TERRAIN.includes(grid.cells[0][1].texture)).toBeTrue();
    });

    it('bfs should return -1 if all cells are walls', () => {
        const grid = new Grid('Small');
        grid.cells.forEach(row => row.forEach(cell => cell.updateTexture('wall')));

        expect(service.bfs(grid)).toBe(-1);
    });

    it('isAllCellsReachable should return false when there are unreachable cells', () => {
        const grid = new Grid('Small');
        setTexture(grid, 1, 2, 'wall');
        setTexture(grid, 2, 1, 'wall');
        setTexture(grid, GRID_INDEX_THREE, 2, 'wall');
        setTexture(grid, 2, GRID_INDEX_THREE, 'wall');

        expect(service.isAllCellsReachable(grid)).toBeFalse();
    });

    it('copyBoard should clone grid cells', () => {
        const board = createBoard();
        setTexture(board.grid, 1, 1, 'water');
        setSpawn(board.grid, 2, 2);
        board.grid.cells[2][2].visited = true;

        const copy = service.copyBoard(board);

        expect(copy.grid).not.toBe(board.grid);
        expect(copy.grid.cells[1][1].texture).toBe('water');
        expect(copy.grid.cells[2][2].object?.texture).toBe(SPAWN);
        expect(copy.grid.cells[2][2].visited).toBeTrue();
    });

    it('validateBoard should be false when spawns are missing', () => {
        const board = createBoard();

        const result = service.validateBoard(board);

        expect(result.isValid).toBeFalse();
    });

    it('validateBoard should retun false when spawns exceed maximum', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setSpawn(board.grid, 2, 0);

        const result = service.validateBoard(board);

        expect(result.isValid).toBeFalse();
    });

    it('validateBoard should return false when not all cells are reachable', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setTexture(board.grid, 1, 2, 'wall');
        setTexture(board.grid, 2, 1, 'wall');
        setTexture(board.grid, GRID_INDEX_THREE, 2, 'wall');
        setTexture(board.grid, 2, GRID_INDEX_THREE, 'wall');

        const result = service.validateBoard(board);

        expect(result.isValid).toBeFalse();
    });

    it('validateBoard should return false when less than  or half the grid is terrain', () => {
        const board = createBoard();
        board.grid.cells.forEach(row => row.forEach(cell => cell.updateTexture('wall')));
        board.grid.cells[0][0].updateTexture('base');
        setSpawn(board.grid, 0, 1);
        setSpawn(board.grid, 0, 2);

        const result = service.validateBoard(board);

        expect(result.isValid).toBeFalse();
    });

    it('validateBoard should return true for a valid board', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);

        const result = service.validateBoard(board);

        expect(result.isValid).toBeTrue();
    });

    it('getSpawnCount should count spawns on the grid', () => {
        const grid = new Grid('Small');
        setSpawn(grid, 0, 0);
        setSpawn(grid, 1, 1);

        expect(service.getSpawnCount(grid)).toBe(2);
    });

    it('tilesToNumbers should map textures to ids', () => {
        const grid = new Grid('Small');
        setTexture(grid, 0, 0, 'wall');
        setTexture(grid, 1, 0, 'water');
        setTexture(grid, 2, 0, 'ice');

        const numbers = service.tilesToNumbers(grid);

        expect(numbers[0][0]).toBe(TILE_ID_WALL);
        expect(numbers[0][1]).toBe(1);
        expect(numbers[0][2]).toBe(2);
    });

    it('gameGridToBoardGrid should turn tile ids to textures', () => {
        const numGrid = [
            [0, 1],
            [2, TILE_ID_WALL],
        ];

        const grid = service.gameGridToBoardGrid(numGrid, SMALL_SIZE_ID);

        expect(grid.cells[0][0].texture).toBe('base');
        expect(grid.cells[0][1].texture).toBe('water');
        expect(grid.cells[1][0].texture).toBe('ice');
        expect(grid.cells[1][1].texture).toBe('wall');
    });

    it('boardToPayload should make the create game payload and preview image', () => {
        const board = createBoard();
        setTexture(board.grid, 0, 0, 'wall');
        setTexture(board.grid, 1, 0, 'water');
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);

        const ctx = { fillStyle: '', fillRect: jasmine.createSpy('fillRect') } as unknown as CanvasRenderingContext2D;
        const canvas = {
            width: 0,
            height: 0,
            getContext: jasmine.createSpy('getContext').and.returnValue(ctx),
            toDataURL: jasmine.createSpy('toDataURL').and.returnValue('image/png'),
        } as unknown as HTMLCanvasElement;
        spyOn(document, 'createElement').and.returnValue(canvas);

        const payload = service.boardToPayload(board);

        expect(payload.size).toBe(SMALL_SIZE_ID);
        expect(payload.mode).toBe(1);
        expect(payload.grid[0][0]).toBe(TILE_ID_WALL);
        expect(payload.objects.spawn.length).toBe(2);
        expect(payload.previewImage).toBe('image/png');
    });
});
