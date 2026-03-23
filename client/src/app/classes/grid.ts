import { Cell } from '@app/classes/cell';
import { WALL } from '@app/constants/board-mapping.constants';
import { Size, SizeId } from '@app/constants/board.constants';

export type SizeKey = Size;

export const SIZES = new Map<SizeKey, number>([
    [Size.Small, SizeId.Small],
    [Size.Medium, SizeId.Medium],
    [Size.Large, SizeId.Large],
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
    resetReachable(): void {
        for (const row of this.cells) {
            for (const cell of row) {
                cell.isReachable = false;
            }
        }
    }

    setAllReachable(): void {
        for (const row of this.cells) {
            for (const cell of row) {
                cell.isReachable = cell.texture !== WALL && !cell.isAvatar;
            }
        }
    }
}
