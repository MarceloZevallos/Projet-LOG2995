import { Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid, SizeKey, SIZES } from '@app/classes/grid';
import { SPAWN_AMOUNTS } from '@app/classes/selector-object';
import { TERRAIN } from '@app/constants/board.constants';
// import { OBJECT_DESCRIPTIONS, OBJECT_NAMES_ENGLISH, OBJECT_NAMES_FRENCH } from '@app/constants/consts';
import { Board } from '@app/interfaces/board';
import { BoardPayload, ObjectsPayload, SPAWN } from '@app/interfaces/board-payload';
import { BoardValidation } from '@app/interfaces/board-validation';
import { GridConfig } from '@app/interfaces/grid-config';
// import { GameObjects } from '@common/game';
import { TILE_ID_TO_NAME } from './edit-board.service';

const SIZE_IDS: { [key: string]: number } = {
    Small: 10,
    Medium: 15,
    Large: 20,
}

const SIZE_ID_TO_NAME: { [key: number]: SizeKey } = {
    10: 'Small',
    15: 'Medium',
    20: 'Large',
}

const MODE_IDS: { [key: string]: number } = {
    classic: 1,
    ctf: 2,
}

const TILE_IDS: { [key: string]: number } = {
    base: 0,
    water: 1,
    ice: 2,
    wall: 3,
};

type SpawnPoint = { row: number; col: number };

type SpawnPayload = { spawn: SpawnPoint[] };

type CreateGamePayload = {
  name: string;
  description: string;
  size: number;
  mode: number;
  grid: number[][];
  objects: SpawnPayload;
  previewImage: string;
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
        for (const row of grid.cells) {
            for (const cell of row) {
                cell.visited = false;
            }
        }
        let nReachable = 0;
        let queue: Cell[] = [];
        let startingX = 0;
        let startingY = 0;
        const nRows = SIZES.get(grid.size) ?? 0;

        let startingCell = grid.cells[startingY][startingX];
        while (true) {
            startingCell = grid.cells[startingY][startingX];
            if (startingCell.texture === WALL) {
                if (startingX < nRows - 1)
                    startingX++;
                else {
                    startingY++;
                    if (startingY >= nRows)
                        return -1;
                    startingX = 0;
                }
            } else break;
        }

        queue.push(startingCell);

        while (queue.length > 0) {
            const currentCell = queue.shift();
            if (currentCell) {
                if (currentCell.visited) continue;
                currentCell.visited = true;
                nReachable++;
                queue = this.bfsVisitCell(grid, currentCell, queue);
            }
        }
        return nReachable;
    }

    private bfsVisitCell(grid: Grid, cell: Cell, queue: Cell[]): Cell[] {
        cell.visited = true;
        const x = cell.x;
        const y = cell.y;

        // For cell over
        if (this.isValidCellPosition(grid, x, y - 1)) {
            const upCell = grid.cells[y - 1][x];
            if (!upCell.visited && upCell.texture !== WALL) {
                queue.push(upCell);
            }
        }
        // For cell under
        if (this.isValidCellPosition(grid, x, y + 1)) {
            const underCell = grid.cells[y + 1][x];
            if (!underCell.visited && underCell.texture !== WALL) {
                queue.push(underCell);
            }
        }
        // For cell to the right
        if (this.isValidCellPosition(grid, x + 1, y)) {
            const rightCell = grid.cells[y][x + 1];
            if (!rightCell.visited && rightCell.texture !== WALL) {
                queue.push(rightCell);
            }
        }
        // For cell to the left
        if (this.isValidCellPosition(grid, x - 1, y)) {
            const leftCell = grid.cells[y][x - 1];
            if (!leftCell.visited && leftCell.texture !== WALL) {
                queue.push(leftCell);
            }
        }
        return queue;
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
                newCell.object = originalCell.object ? originalCell.object : null;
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
        const nSpawnsNeeded = SPAWN_AMOUNTS.get(board.grid.size) ?? 0;
        const currentSpawns = this.getSpawnCount(board.grid);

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
        if (currentSpawns < nSpawnsNeeded) {
            return {
                isValid: false,
                message: `Vous devez placer ${nSpawnsNeeded} points de départ.\nActuellement: ${currentSpawns}`,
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
                if (cell.object && cell.object.texture === SPAWN)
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

    gameGridToBoardGrid(numGrid: number[][], size: number): Grid {
        const sizeKey = SIZE_ID_TO_NAME[size] ?? 'Small';
        const grid: Grid = new Grid(sizeKey, false);
        const nRows = numGrid.length;

        for (let row = 0; row < nRows; ++row) {
            const cellRow: Cell[] = [];
            for (let col = 0; col < nRows; ++col) {
                const cell = new Cell(col, row);
                const tileNum = numGrid[row]?.[col] ?? TILE_IDS[BASE];
                const texture = TILE_ID_TO_NAME[tileNum] ?? BASE;
                cell.updateTexture(texture);
                cellRow.push(cell);
            }
            grid.cells.push(cellRow);
        }
        return grid;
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

    boardToPayload(board: Board): CreateGamePayload {
        const numberGrid = this.tilesToNumbers(board.grid);
        const spawns: SpawnPoint[] = [];
        board.grid.cells.forEach(cellRow => {
            cellRow.forEach(cell => {
                if (cell.object && cell.object.texture === SPAWN) {
                    const spawnPoint: SpawnPoint = { row: cell.x, col: cell.y };
                    spawns.push(spawnPoint);
                }
            });
        });

        const payload: CreateGamePayload = {
            name: board.name,
            description: board.description,
            size: SIZE_IDS[board.size],
            mode: MODE_IDS[board.mode],
            grid: numberGrid,
            previewImage: this.buttonPreviewImage(numberGrid),
            objects: { spawn: spawns },
        };
        return payload;
    }

    getBoardPayload(board: Board): BoardPayload {
        const numGrid = this.tilesToNumbers(board.grid);
        const modeNum = board.mode === 'classic' ? 1 : 2;
        const payload: BoardPayload = {
            name: board.name,
            description: board.description,
            size: SIZE_IDS[board.size] ?? 0,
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
