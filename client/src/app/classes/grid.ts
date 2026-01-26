import { Cell } from '@app/classes/cell';

const SMALL_SIZE = 10;
const MEDIUM_SIZE = 15;
const LARGE_SIZE = 20;

export class Grid {
    cells: Cell[][];
    size: string;

    constructor(size: string = 'small') {
        this.size = size;
        this.cells = this.initCellsBySize(size);
    } 

    private initCellsBySize(size: string = 'small'): Cell[][] {
        if (size === 'small') return this.initCells(SMALL_SIZE);
        else if (size === 'medium') return this.initCells(MEDIUM_SIZE);
        else return this.initCells(LARGE_SIZE);
    }

    private initCells(nCols: number): Cell[][] {
        
        const cells: Cell[][] = [];
        for (let i = 0; i < nCols; ++i) {
            const col: Cell[] = [];
            for (let j = 0; j < nCols; ++j) {
            const newCell: Cell = new Cell();
                col.push(newCell);
            }

            cells.push(col);
        }
        return cells;
    }
}