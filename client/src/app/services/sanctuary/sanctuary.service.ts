import { Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { GridCoord } from '@common/game';

@Injectable({
    providedIn: 'root',
})
export class SanctuaryService {
    isUnderSanctuary(cell: Cell, grid: Grid): boolean {
        for (let dx = -1; dx <= 0; ++dx) {
            for (let dy = -1; dy <= 0; ++dy) {
                const newX = cell.x + dx;
                const newY = cell.y + dy;
                if (!this.isWithinGrid(newX, newY, grid)) continue;
                const currentCell = grid.cells[newY][newX];
                if (currentCell.object?.texture.includes('sanctuary')) return true;
            }
        }
        return false;
    }

    getSanctuaryPos(cell: Cell, grid: Grid): GridCoord | undefined {
        for (let dx = -1; dx <= 0; ++dx) {
            for (let dy = -1; dy <= 0; ++dy) {
                const newX = cell.x + dx;
                const newY = cell.y + dy;
                if (!this.isWithinGrid(newX, newY, grid)) continue;
                const currentCell = grid.cells[newY][newX];
                if (currentCell.object?.texture.includes('sanctuary')) {
                    const position: GridCoord = { row: newX, col: newY };
                    return position;
                }
            }
        }
        return;
    }

    isSanctuaryActive(sanctuaryPos: GridCoord, inactiveSanctuaries: GridCoord[]): boolean {
        return !inactiveSanctuaries.some(sanct => this.isSamePosition(sanct, sanctuaryPos));
    }

    private isSamePosition(pos1: GridCoord, pos2: GridCoord | undefined): boolean {
        return pos1.col === pos2?.col && pos1.row === pos2?.row;
    }

    private isWithinGrid(col: number, row: number, grid: Grid): boolean {
        if (row < 0 || col < 0) return false;
        if (row >= grid.cells.length) return false;
        return col < grid.cells[row].length;
    }
}
