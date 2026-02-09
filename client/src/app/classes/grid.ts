import { Cell } from '@app/classes/cell';
import { LARGE_SIZE, MEDIUM_SIZE, SMALL_SIZE } from '@app/constants/consts';

export type SizeKey = 'Small' | 'Medium' | 'Large';

export const SIZES = new Map<SizeKey, number>([
    ['Small', SMALL_SIZE],
    ['Medium', MEDIUM_SIZE],
    ['Large', LARGE_SIZE],
]);

export class Grid {
    cells: Cell[][];
    size: SizeKey;

    constructor(size: SizeKey, shouldInitCells: boolean = true) {
        this.size = size;
        this.cells = shouldInitCells ? this.initCellsBySize(size) : [];
    }

    private initCellsBySize(size: SizeKey): Cell[][] {
        const nRows = SIZES.get(size) ?? 0;
        return this.initCells(nRows);
    }

    private initCells(nCols: number): Cell[][] {

        const cells: Cell[][] = [];
        for (let i = 0; i < nCols; ++i) {
            const col: Cell[] = [];
            for (let j = 0; j < nCols; ++j) {
                const newCell: Cell = new Cell(j, i);
                col.push(newCell);
            }

            cells.push(col);
        }
        return cells;
    }
}
