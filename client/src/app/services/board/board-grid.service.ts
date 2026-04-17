import { Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid, SizeKey } from '@app/classes/grid';
import { BASE, SIZE_ID_TO_STRING, TILE_IDS, TILE_ID_TO_NAME } from '@app/constants/board-mapping.constants';
import { Size } from '@app/constants/board.constants';

@Injectable({
    providedIn: 'root',
})
export class BoardGridService {
    getCellLine(grid: Grid, lastCell: Cell | null, currentCell: Cell): Cell[] {
        if (!lastCell) return [currentCell];

        const cells: Cell[] = [];
        let x0 = lastCell.x;
        let y0 = lastCell.y;
        const x1 = currentCell.x;
        const y1 = currentCell.y;

        const dx = Math.abs(x1 - x0);
        const sx = x0 < x1 ? 1 : -1;
        const dy = -Math.abs(y1 - y0);
        const sy = y0 < y1 ? 1 : -1;
        let errorTerm = dx + dy;

        while (true) {
            if (this.isInsideGrid(grid, x0, y0)) {
                cells.push(grid.cells[y0][x0]);
            }
            if (x0 === x1 && y0 === y1) break;
            const doubledErrorTerm = 2 * errorTerm;
            if (doubledErrorTerm >= dy) {
                errorTerm += dy;
                x0 += sx;
            }
            if (doubledErrorTerm <= dx) {
                errorTerm += dx;
                y0 += sy;
            }
        }
        return cells;
    }

    gameGridToBoardGrid(numGrid: number[][], size: number): Grid {
        const sizeKey: SizeKey = SIZE_ID_TO_STRING.get(size) ?? Size.Small;
        const grid: Grid = new Grid(sizeKey, false);
        const nRows = numGrid.length;

        for (let row = 0; row < nRows; ++row) {
            const cellRow: Cell[] = [];
            for (let col = 0; col < nRows; ++col) {
                const cell = new Cell(col, row);
                const tileNum = numGrid[row]?.[col] ?? TILE_IDS[BASE];
                const texture = TILE_ID_TO_NAME.get(tileNum) ?? BASE;
                cell.updateTexture(texture);
                cellRow.push(cell);
            }
            grid.cells.push(cellRow);
        }
        return grid;
    }

    private isInsideGrid(grid: Grid, col: number, row: number): boolean {
        if (row < 0 || row >= grid.cells.length) return false;
        return col >= 0 && col < grid.cells[row].length;
    }
}
