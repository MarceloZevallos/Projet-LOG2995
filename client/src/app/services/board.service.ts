import { Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid, SizeKey, SIZES } from '@app/classes/grid';
import { TERRAIN } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { BoardPayload, ObjectsPayload, SPAWN } from '@app/interfaces/board-payload';
import { BoardValidation } from '@app/interfaces/board-validation';
import { GridConfig } from '@app/interfaces/grid-config';
import { getSpawnLimitsByGridSize } from '@app/services/spawn-limits';

const SIZE_ID_SMALL = 1;
const SIZE_ID_MEDIUM = 2;
const SIZE_ID_LARGE = SIZE_ID_SMALL + SIZE_ID_MEDIUM;

const SIZE_IDS = new Map<string, number>([
    ['small', SIZE_ID_SMALL],
    ['medium', SIZE_ID_MEDIUM],
    ['large', SIZE_ID_LARGE],
]);

const TILE_IDS: { [key: string]: number } = {
    base: 0,
    water: 1,
    ice: 2,
    wall: 3,
};

const BASE = 'base';
const WATER = 'water';
const ICE = 'ice';
const WALL = 'wall';

const BASE_COLOR = '#6dbf4b';
const WATER_COLOR = '#4aa3df';
const ICE_COLOR = '#f0f0f0';
const WALL_COLOR = '#3b3b3b';

@Injectable({
    providedIn: 'root',
})
export class BoardService {
    config: GridConfig = {
        mode: 'classic',
        size: 'Small',
    };

    createBoard(): Board {
        const board: Board = {
            name: '',
            description: '',
            size: this.config.size,
            mode: this.config.mode,
            grid: new Grid(this.config.size),
        };
        return board;
    }

    setConfig(mode: string, size: SizeKey) {
        this.config.mode = mode;
        this.config.size = size;
    };

    getCellLine(grid: Grid, lastCell: Cell, currentCell: Cell) {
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
        let err = dx + dy;

        while (true) {
            if (y0 >= 0 && y0 < grid.cells.length && x0 >= 0 && x0 < grid.cells[y0].length) {
                cells.push(grid.cells[y0][x0]);
            }
            if (x0 === x1 && y0 === y1) break;
            const e2 = 2 * err;
            if (e2 >= dy) {
                err += dy;
                x0 += sx;
            }
            if (e2 <= dx) {
                err += dx;
                y0 += sy;
            }
        }
        return cells;
    }

    wallCount(grid: Grid): number {
        let nWalls = 0;
        for (const row of grid.cells) {
            for (const cell of row) {
                if (cell.texture === WALL) nWalls++;
            }
        }
        return nWalls;
    }

    terrainCount(grid: Grid): number {
        let nTerrain = 0;
        for (const row of grid.cells) {
            for (const cell of row) {
                if (TERRAIN.includes(cell.texture)) nTerrain++;
            }
        }
        return nTerrain;
    }

    isHalfTerrain(grid: Grid): boolean {
        const nRows = SIZES.get(grid.size) ?? 0;
        const nCells = nRows * nRows;
        return this.terrainCount(grid) >= (nCells / 2);
    }

    isAllCellsReachable(grid: Grid): boolean {
        const nReachable = this.bfs(grid);
        const nRows = SIZES.get(grid.size) ?? 0;
        const nCells = nRows * nRows;
        const nWalls = this.wallCount(grid);
        return nWalls + nReachable === nCells;
    }

    isAllTerrainReachable(grid: Grid): boolean {
        const nTerrain = this.terrainCount(grid);
        const nReachable = this.bfs(grid);
        return nTerrain === nReachable;
    }

    bfs(grid: Grid): number {
        this.resetVisitedCells(grid);

        const startingCell = this.findFirstWalkableCell(grid);
        if (!startingCell) return -1;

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
        const nRows = SIZES.get(grid.size) ?? 0;
        for (let y = 0; y < nRows; y++) {
            for (let x = 0; x < nRows; x++) {
                const cell = grid.cells[y][x];
                if (cell.texture !== WALL) return cell;
            }
        }
        return null;
    }

    private countReachableCells(grid: Grid, startingCell: Cell): number {
        let nReachable = 0;
        const queue: Cell[] = [startingCell];

        while (queue.length > 0) {
            const currentCell = queue.shift();
            if (!currentCell || currentCell.visited) continue;

            currentCell.visited = true;
            nReachable++;
            this.bfsVisitCell(grid, currentCell, queue);
        }

        return nReachable;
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
        if (!this.isValidCellPosition(grid, x, y)) return;

        const neighborCell = grid.cells[y][x];
        if (!neighborCell.visited && neighborCell.texture !== WALL) {
            queue.push(neighborCell);
        }
    }

    private isValidCellPosition(grid: Grid, x: number, y: number): boolean {
        if (x < 0 || y < 0) return false;
        const nRows = SIZES.get(grid.size);
        if (nRows) {
            if (x >= nRows || y >= nRows) return false;
        }
        return true;
    }

    copyBoard(board: Board): Board {
        const copy: Board = {
            name: board.name,
            description: board.description,
            mode: board.mode,
            size: board.size,
            grid: new Grid(board.grid.size, false),
        };
        copy.grid.cells = [];

        const nRows = SIZES.get(board.grid.size) ?? 0;
        for (let y = 0; y < nRows; ++y) {
            const row: Cell[] = [];
            for (let x = 0; x < nRows; ++x) {
                const originalCell = board.grid.cells[y][x];
                const newCell = new Cell(x, y);
                newCell.texture = originalCell.texture;
                newCell.path = originalCell.path;
                newCell.object = originalCell.object ?? null;
                newCell.objectPath = originalCell.objectPath;
                newCell.visited = originalCell.visited;
                newCell.id = originalCell.id;
                row.push(newCell);
            }
            copy.grid.cells.push(row);
        }

        return copy;
    }

    validateBoard(board: Board): BoardValidation {
        if (!board)
            return { isValid: false, message: 'L\'état du jeu est invalide.' };

        const isAllCellsReachable = this.isAllCellsReachable(board.grid);
        const isHalfTerrain = this.isHalfTerrain(board.grid);
        const gridSize = SIZES.get(board.grid.size) ?? board.grid.cells.length;
        const limits = getSpawnLimitsByGridSize(gridSize);
        const currentSpawns = this.getSpawnCount(board.grid);

        if (currentSpawns < limits.min) {
            return {
                isValid: false,
                message: `Vous devez placer ${limits.min} points de dÃ©part.\nActuellement: ${currentSpawns}`,
            };
        }
        if (currentSpawns > limits.max) {
            return {
                isValid: false,
                message: `Vous avez dÃ©passÃ© le maximum de ${limits.max} points de dÃ©part.`,
            };
        }

        if (!isAllCellsReachable) {
            return {
                isValid: false,
                message: `Toutes les tuiles de terrain doivent être atteignable`,
            };
        }

        if (!isHalfTerrain) {
            return {
                isValid: false,
                message: `Plus de 50% de la surface de la carte doit être occupée par des tuiles de terrain`,
            };
        }
        if (!board.grid.cells || board.grid.cells.length === 0) {
            return { isValid: false, message: 'La grille est vide.' };
        }

        return { isValid: true, message: '' };
    }

    getSpawnCount(grid: Grid): number {
        let n = 0;
        grid.cells.forEach(row => {
            row.forEach(cell => {
                if (cell.object?.texture === SPAWN)
                    ++n;
            });
        });
        return n;
    }

    tilesToNumbers(grid: Grid): number[][] {
        const numGrid: number[][] = [];
        grid.cells.forEach(row => {
            const numRow: number[] = [];
            row.forEach(cell => {
                const tileNum = TILE_IDS[cell.texture];
                numRow.push(tileNum);
            });
            numGrid.push(numRow);
        });
        return numGrid;
    }

    getObjectsPayload(grid: Grid): ObjectsPayload {
        const payload: ObjectsPayload = {
            spawn: [],
        };
        grid.cells.forEach(row => {
            row.forEach(cell => {
                if (cell.object) {
                    const obj = {
                        row: cell.x,
                        col: cell.y,
                    };

                    if (cell.object.texture === SPAWN)
                        payload.spawn.push(obj);
                }
            });
        });

        return payload;
    }

    getBoardPayload(board: Board): BoardPayload {
        const numGrid = this.tilesToNumbers(board.grid);
        const modeNum = board.mode === 'classic' ? 1 : 2;
        const payload: BoardPayload = {
            name: board.name,
            description: board.description,
            size: SIZE_IDS.get(String(board.size).toLowerCase()) ?? 0,
            mode: modeNum,
            grid: numGrid,
            objects: this.getObjectsPayload(board.grid),
            previewImage: this.buttonPreviewImage(numGrid),
        };
        return payload;
    }

    private buttonPreviewImage(grid: number[][]): string {
        const size = grid.length;
        const scale = 8;
        const canvas = document.createElement('canvas');

        canvas.width = size * scale;
        canvas.height = size * scale;

        const ctx = canvas.getContext('2d');
        if (!ctx) return '';

        for (let row = 0; row < size; row++) {
            for (let col = 0; col < size; col++) {
                const val = grid[row][col];

                if (val === TILE_IDS[WALL]) ctx.fillStyle = WALL_COLOR;
                else if (val === TILE_IDS[WATER]) ctx.fillStyle = WATER_COLOR;
                else if (val === TILE_IDS[BASE]) ctx.fillStyle = BASE_COLOR;
                else if (val === TILE_IDS[ICE]) ctx.fillStyle = ICE_COLOR;

                ctx.fillRect(col * scale, row * scale, scale, scale);
            }
        }
        return canvas.toDataURL('image/png');
    }
}
