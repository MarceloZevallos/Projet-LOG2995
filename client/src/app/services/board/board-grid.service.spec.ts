import { TestBed } from '@angular/core/testing';
import { Grid, SIZES } from '@app/classes/grid';
import { Size } from '@app/constants/board.constants';
import { BoardGridService } from './board-grid.service';

describe('BoardGridService', () => {
    let service: BoardGridService;

    const SMALL_SIZE_ID = SIZES.get(Size.Small) ?? 0;
    const TILE_ID_WALL = 3;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(BoardGridService);
    });

    it('getCellLine should return a line of cells to then use', () => {
        const grid = new Grid(Size.Small);
        const line = service.getCellLine(grid, grid.cells[0][0], grid.cells[2][2]);

        expect(line.length).toBeGreaterThan(0);
        expect(line[0]).toBe(grid.cells[0][0]);
        expect(line[line.length - 1]).toBe(grid.cells[2][2]);
    });

    it('getCellLine should return current cell when last cell is null', () => {
        const grid = new Grid(Size.Small);
        const line = service.getCellLine(grid, null, grid.cells[1][1]);

        expect(line).toEqual([grid.cells[1][1]]);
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
});
