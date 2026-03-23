import { Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid, SIZES } from '@app/classes/grid';
import { WALL } from '@app/constants/board-mapping.constants';
import { TERRAIN } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { BoardValidation, BoardValidationCheck } from '@app/interfaces/board-validation';
import { getSpawnLimitsByGridSize } from '@app/services/board/spawn-limits';

@Injectable({
    providedIn: 'root',
})
export class BoardValidationService {
    validateBoard(board: Board): BoardValidation {
        if (!board) {
            return { isValid: false, message: 'L\'etat du jeu est invalide.', checks: [] };
        }

        if (!board.grid.cells || board.grid.cells.length === 0) {
            return { isValid: false, message: 'La grille est vide.', checks: [] };
        }

        const gridSize = SIZES.get(board.grid.size) ?? board.grid.cells.length;
        const limits = getSpawnLimitsByGridSize(gridSize);
        const currentSpawns = this.getSpawnCount(board.grid);
        const checks = this.buildChecks(board.grid, currentSpawns, limits.min);
        const firstFailedCheck = checks.find((check) => !check.isValid);

        return {
            isValid: !firstFailedCheck,
            message: firstFailedCheck?.label ?? '',
            checks,
        };
    }

    private getSpawnCount(grid: Grid): number {
        let spawnCount = 0;
        grid.cells.forEach((row) => {
            row.forEach((cell) => {
                if (cell.object?.texture === SPAWN)
                    ++spawnCount;
            });
        });
        return spawnCount;
    }

    private buildChecks(grid: Grid, currentSpawns: number, minSpawns: number): BoardValidationCheck[] {
        return [
            {
                key: 'spawn-min',
                label: currentSpawns >= minSpawns
                    ? `Minimum de ${minSpawns} points de depart atteint.`
                    : `Minimum: ${minSpawns} points de depart. Actuellement: ${currentSpawns}.`,
                isValid: currentSpawns >= minSpawns,
            },
            {
                key: 'reachability',
                label: this.isAllCellsReachable(grid)
                    ? 'Toutes les tuiles de terrain sont accessibles.'
                    : 'Des tuiles de terrain sont inaccessibles.',
                isValid: this.isAllCellsReachable(grid),
            },
            {
                key: 'terrain',
                label: this.isHalfTerrain(grid)
                    ? '50%+ de la carte est en terrain.'
                    : 'Moins de 50% de la carte est en terrain.',
                isValid: this.isHalfTerrain(grid),
            },
        ];
    }

    private wallCount(grid: Grid): number {
        let wallCount = 0;
        for (const row of grid.cells) {
            for (const cell of row) {
                if (cell.texture === WALL)
                    wallCount++;
            }
        }
        return wallCount;
    }

    private terrainCount(grid: Grid): number {
        let terrainCount = 0;
        for (const row of grid.cells) {
            for (const cell of row) {
                if (TERRAIN.includes(cell.texture))
                    terrainCount++;
            }
        }
        return terrainCount;
    }

    private isHalfTerrain(grid: Grid): boolean {
        const rowCount = SIZES.get(grid.size) ?? 0;
        const cellCount = rowCount * rowCount;
        return this.terrainCount(grid) >= (cellCount / 2);
    }

    private isAllCellsReachable(grid: Grid): boolean {
        const reachableCellCount = this.bfs(grid);
        const rowCount = SIZES.get(grid.size) ?? 0;
        const cellCount = rowCount * rowCount;
        const wallCount = this.wallCount(grid);
        return wallCount + reachableCellCount === cellCount;
    }

    private bfs(grid: Grid): number {
        this.resetVisitedCells(grid);

        const startingCell = this.findFirstWalkableCell(grid);
        if (!startingCell)
            return -1;

        return this.countReachableCells(grid, startingCell);
    }

    private resetVisitedCells(grid: Grid): void {
        for (const row of grid.cells) {
            for (const cell of row) {
                cell.visited = false;
            }
        }
    }

    private findFirstWalkableCell(grid: Grid): Cell | null {
        const rowCount = SIZES.get(grid.size) ?? 0;
        for (let y = 0; y < rowCount; y++) {
            for (let x = 0; x < rowCount; x++) {
                const cell = grid.cells[y][x];
                if (cell.texture !== WALL)
                    return cell;
            }
        }
        return null;
    }

    private countReachableCells(grid: Grid, startingCell: Cell): number {
        let reachableCellCount = 0;
        const queue: Cell[] = [startingCell];

        while (queue.length > 0) {
            const currentCell = queue.shift();
            if (!currentCell || currentCell.visited)
                continue;

            currentCell.visited = true;
            reachableCellCount++;
            this.bfsVisitCell(grid, currentCell, queue);
        }

        return reachableCellCount;
    }

    private bfsVisitCell(grid: Grid, cell: Cell, queue: Cell[]): void {
        const x = cell.x;
        const y = cell.y;
        this.tryEnqueueNeighbor(grid, x, y - 1, queue);
        this.tryEnqueueNeighbor(grid, x, y + 1, queue);
        this.tryEnqueueNeighbor(grid, x + 1, y, queue);
        this.tryEnqueueNeighbor(grid, x - 1, y, queue);
    }

    private tryEnqueueNeighbor(grid: Grid, x: number, y: number, queue: Cell[]): void {
        if (!this.isValidCellPosition(grid, x, y))
            return;

        const neighborCell = grid.cells[y][x];
        if (!neighborCell.visited && neighborCell.texture !== WALL) {
            queue.push(neighborCell);
        }
    }

    private isValidCellPosition(grid: Grid, x: number, y: number): boolean {
        if (x < 0 || y < 0)
            return false;
        const rowCount = SIZES.get(grid.size);
        if (rowCount) {
            if (x >= rowCount || y >= rowCount)
                return false;
        }
        return true;
    }
}
