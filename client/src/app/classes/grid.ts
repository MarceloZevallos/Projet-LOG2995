import { Cell } from '@app/classes/cell';

export const SMALL_SIZE = 10;
export const MEDIUM_SIZE = 15;
export const LARGE_SIZE = 20;

export enum SIZES {
    'Small' = 10,
    'Medium' = 15,
    'Large' = 20
}

export type SizeKey = keyof typeof SIZES;

export class Grid {
    cells: Cell[][];
    size: SizeKey;

    constructor(size: SizeKey, shouldInitCells: boolean = true) {
        this.size = size;
        this.cells = shouldInitCells ? this.initCellsBySize(size) : [];
    }

    private initCellsBySize(size: SizeKey): Cell[][] {
        const nRows = SIZES[size] ?? 0;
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