import { Cell } from "@app/classes/cell"

export class Grid {
    cells: Cell[][];
    size: string;

    constructor(size: string = "small") {
        this.size = size;
        this.cells = this.initCellsBySize(size);
    } 

    private initCellsBySize(size: string = "small"): Cell[][] {
        if (size === "small") return this.initCells(10);
        else if (size === "medium") return this.initCells(15);
        else return this.initCells(20);
    }

    private initCells(nCols: number): Cell[][] {
        
        let cells: Cell[][] = []
        for (let i: number = 0; i < nCols; ++i) {
            let col: Cell[] = [];
            for (let j = 0; j < nCols; ++j) {
                let newCell: Cell = new Cell();
                col.push(newCell);
            }

            cells.push(col);
        }
        return cells;
    }
}