import { TestBed } from '@angular/core/testing';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { DOOR_CLOSED, FLAG, WALL } from '@app/constants/board-mapping.constants';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { BoardValidationService } from './board-validation.service';

describe('BoardValidationService', () => {
    let service: BoardValidationService;

    const GRID_INDEX_THREE = 3;
    const CENTER_INDEX = 2;
    const MAX_INDEX = 4;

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

    const setFlag = (grid: Grid, x: number, y: number) => {
        grid.cells[y][x].object = { texture: FLAG } as unknown as Cell['object'];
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

    it('validateBoard should require exactly one flag in CTF mode', () => {
        const board = createBoard();
        board.mode = GameMode.Ctf;
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);

        const result = service.validateBoard(board);

        expect(result.isValid).toBeFalse();
        expect(result.checks?.find((check) => check.key === 'flag-count')?.isValid).toBeFalse();
    });

    it('validateBoard should reject a flag in classic mode', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setFlag(board.grid, 2, 2);

        const result = service.validateBoard(board);

        expect(result.isValid).toBeFalse();
        expect(result.checks?.find((check) => check.key === 'flag-count')?.isValid).toBeFalse();
    });

    it('validateBoard should reject a flag placed on a non-terrain tile in CTF mode', () => {
        const board = createBoard();
        board.mode = GameMode.Ctf;
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setTexture(board.grid, 2, 2, 'wall');
        setFlag(board.grid, 2, 2);

        const result = service.validateBoard(board);

        expect(result.isValid).toBeFalse();
        expect(result.checks?.find((check) => check.key === 'flag-valid')?.isValid).toBeFalse();
    });

    it('validateBoard should accept a valid CTF board with one flag on terrain', () => {
        const board = createBoard();
        board.mode = GameMode.Ctf;
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setFlag(board.grid, 2, 2);

        const result = service.validateBoard(board);

        expect(result.isValid).toBeTrue();
        expect(result.checks?.find((check) => check.key === 'flag-count')?.isValid).toBeTrue();
        expect(result.checks?.find((check) => check.key === 'flag-valid')?.isValid).toBeTrue();
    });

    it('validateBoard should accept a door between two walls on one axis and terrain on the other', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setTexture(board.grid, CENTER_INDEX, CENTER_INDEX, DOOR_CLOSED);
        setTexture(board.grid, CENTER_INDEX, CENTER_INDEX - 1, WALL);
        setTexture(board.grid, CENTER_INDEX, CENTER_INDEX + 1, WALL);
        setTexture(board.grid, CENTER_INDEX - 1, CENTER_INDEX, 'base');
        setTexture(board.grid, CENTER_INDEX + 1, CENTER_INDEX, 'base');

        const result = service.validateBoard(board);

        expect(result.checks?.find((check) => check.key === 'doors')?.isValid).toBeTrue();
    });

    it('validateBoard should reject a door placed on a grid edge', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setTexture(board.grid, 0, 0, DOOR_CLOSED);

        const result = service.validateBoard(board);

        expect(result.checks?.find((check) => check.key === 'doors')?.isValid).toBeFalse();
    });

    it('validateBoard should reject a door not bounded by walls on a single axis', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setTexture(board.grid, CENTER_INDEX, CENTER_INDEX, DOOR_CLOSED);
        setTexture(board.grid, CENTER_INDEX, CENTER_INDEX - 1, WALL);
        setTexture(board.grid, CENTER_INDEX + 1, CENTER_INDEX, WALL);
        setTexture(board.grid, CENTER_INDEX, CENTER_INDEX + 1, 'base');
        setTexture(board.grid, CENTER_INDEX - 1, CENTER_INDEX, 'base');

        const result = service.validateBoard(board);

        expect(result.checks?.find((check) => check.key === 'doors')?.isValid).toBeFalse();
    });

    it('validateBoard should reject open terrain enclosed behind a closed door', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);

        for (let x = 0; x <= MAX_INDEX; x++) {
            setTexture(board.grid, x, ONE_LINE_START, WALL);
            setTexture(board.grid, x, ONE_LINE_END, WALL);
        }
        setTexture(board.grid, ONE_LINE_START, CENTER_INDEX, WALL);
        setTexture(board.grid, MAX_INDEX, CENTER_INDEX, WALL);
        setTexture(board.grid, CENTER_INDEX, ONE_LINE_START, DOOR_CLOSED);

        const result = service.validateBoard(board);

        expect(result.checks?.find((check) => check.key === 'reachability')?.isValid).toBeFalse();
    });

    it('validateBoard should reject a sanctuary that has no reachable adjacent tile', () => {
        const board = createBoard();
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        board.grid.cells[1][1].object = { texture: 'sanctuary-attack' } as unknown as Cell['object'];

        const blockingTiles = [
            [0, 1],
            [0, 2],
            [1, 0],
            [2, 0],
            [GRID_INDEX_THREE, 1],
            [GRID_INDEX_THREE, 2],
            [1, GRID_INDEX_THREE],
            [2, GRID_INDEX_THREE],
        ];
        for (const [x, y] of blockingTiles) {
            setTexture(board.grid, x, y, WALL);
        }

        const result = service.validateBoard(board);

        expect(result.checks?.find((check) => check.key === 'sanctuary-accessibility')?.isValid).toBeFalse();
    });
});

const ONE_LINE_START = 1;
const ONE_LINE_END = 3;
