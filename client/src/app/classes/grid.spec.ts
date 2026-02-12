import { Grid } from './grid';
import { SMALL_SIZE } from '@app/constants/consts';

describe('Grid', () => {
    it('should initialize cells based on size', () => {
        const grid = new Grid('Small');
        expect(grid.size).toBe('Small');
        expect(grid.cells.length).toBe(SMALL_SIZE);
        expect(grid.cells[0].length).toBe(SMALL_SIZE);
        expect(grid.cells[0][0].position).toEqual({ x: 0, y: 0 });
        expect(grid.cells[1][2].position).toEqual({ x: 2, y: 1 });
    });

    it('new Grid with false init should have a cells array length of 0', () => {
        const grid = new Grid('Small', false);
        expect(grid.cells.length).toBe(0);
    });
});
