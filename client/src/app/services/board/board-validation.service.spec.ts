import { TestBed } from '@angular/core/testing';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { BoardValidationService } from './board-validation.service';

describe('BoardValidationService', () => {
    let service: BoardValidationService;

    const GRID_INDEX_THREE = 3;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(BoardValidationService);
    });

    const createBoard = (): Board => ({
        name: 'Board',
        description: 'Desc',
        size: Size.Small,
        mode: GameMode.Classic,
        grid: new Grid(Size.Small),
    });

    const setTexture = (grid: Grid, x: number, y: number, texture: string) => {
        grid.cells[y][x].updateTexture(texture);
    };

    const setSpawn = (grid: Grid, x: number, y: number) => {
        grid.cells[y][x].object = { texture: SPAWN } as unknown as Cell['object'];
    };

    it('validateBoard should be false when spawns are missing', () => {
        const board = createBoard();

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

    it('validateBoard should return false when less than half the grid is terrain', () => {
        const board = createBoard();
        board.grid.cells.forEach((row) => row.forEach((cell) => cell.updateTexture('wall')));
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
});
