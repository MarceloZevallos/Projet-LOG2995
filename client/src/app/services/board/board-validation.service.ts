import { Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid, SIZES } from '@app/classes/grid';
import { DOOR_CLOSED, DOOR_OPENED, FLAG, SPAWN, WALL } from '@app/constants/board-mapping.constants';
import { GameMode, TERRAIN } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { BoardValidation, BoardValidationCheck } from '@app/interfaces/board-validation';
import { getSpawnLimitsByGridSize } from '@app/services/board/object-limits';

@Injectable({
    providedIn: 'root',
})
export class BoardValidationService {
    validateBoard(board: Board): BoardValidation {
        if (!board) {
            return { isValid: false, message: 'L etat du jeu est invalide.', checks: [] };
        }

        if (!board.grid.cells || board.grid.cells.length === 0) {
            return { isValid: false, message: 'La grille est vide.', checks: [] };
        }

        const gridSize = SIZES.get(board.grid.size) ?? board.grid.cells.length;
        const limits = getSpawnLimitsByGridSize(gridSize);
        const currentSpawns = this.getObjectCount(board.grid, SPAWN);
        const currentFlags = this.getObjectCount(board.grid, FLAG);
        const checks = this.buildChecks(board, currentSpawns, currentFlags, limits.min);
        const firstFailedCheck = checks.find((check) => !check.isValid);

        return {
            isValid: !firstFailedCheck,
            message: firstFailedCheck?.label ?? '',
            checks,
        };
    }

    private buildChecks(board: Board, currentSpawns: number, currentFlags: number, minSpawns: number): BoardValidationCheck[] {
        const grid = board.grid;
        const isCtf = board.mode === GameMode.Ctf;

        return [
            {
                key: 'flag-count',
                label: isCtf
                    ? currentFlags === 1
                        ? 'Le drapeau requis pour le mode CTF est place.'
                        : `Le mode CTF exige exactement 1 drapeau. Actuellement: ${currentFlags}.`
                    : currentFlags === 0
                        ? 'Aucun drapeau n est place en mode classique.'
                        : 'Le drapeau est reserve au mode CTF.',
                isValid: isCtf ? currentFlags === 1 : currentFlags === 0,
            },
            {
                key: 'flag-valid',
                label: this.isFlagPlacementValid(grid)
                    ? 'Le drapeau est place sur une tuile valide.'
                    : 'Le drapeau doit etre place sur une tuile de terrain valide.',
                isValid: currentFlags !== 1 || this.isFlagPlacementValid(grid),
            },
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
                    : 'Des tuiles sont inaccessibles.',
                isValid: this.isAllCellsReachable(grid),
            },
            {
                key: 'terrain',
                label: this.isHalfTerrain(grid)
                    ? '50%+ de la carte est en terrain.'
                    : 'Au moins 50% de la carte doit etre du terrain.',
                isValid: this.isHalfTerrain(grid),
            },
            {
                key: 'doors',
                label: this.isAllDoorsValid(grid)
                    ? 'Toutes les portes sont valides.'
                    : 'Les portes doivent etre entre deux murs sur le meme axe et ne pas etre en bordure.',
                isValid: this.isAllDoorsValid(grid),
            },
            {
                key: 'sanctuary-accessibility',
                label: this.areAllSanctuariesAccessible(grid)
                    ? 'Tous les sanctuaires sont accessibles.'
                    : 'Chaque sanctuaire doit avoir au moins une case adjacente atteignable.',
                isValid: this.areAllSanctuariesAccessible(grid),
            },
        ];
    }

    private getObjectCount(grid: Grid, texture: string): number {
        let objectCount = 0;

        grid.cells.forEach((row) => {
            row.forEach((cell) => {
                if (cell.object?.texture === texture) {
                    ++objectCount;
                }
            });
        });

        return objectCount;
    }

    private wallCount(grid: Grid): number {
        let wallCount = 0;
        for (const row of grid.cells) {
            for (const cell of row) {
                if (cell.texture === WALL) {
                    wallCount++;
                }
            }
        }
        return wallCount;
    }

    private terrainCount(grid: Grid): number {
        let terrainCount = 0;
        for (const row of grid.cells) {
            for (const cell of row) {
                if (TERRAIN.includes(cell.texture)) {
                    terrainCount++;
                }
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
        const sanctuaryFootprint = this.getSanctuaryFootprint(grid);
        const reachableCellCount = this.bfs(grid, sanctuaryFootprint);
        const rowCount = SIZES.get(grid.size) ?? 0;
        const cellCount = rowCount * rowCount;
        const wallCount = this.wallCount(grid);
        return wallCount + sanctuaryFootprint.size + reachableCellCount === cellCount;
    }

    private bfs(grid: Grid, sanctuaryFootprint: Set<string>): number {
        this.resetVisitedCells(grid);

        const startingCell = this.findFirstWalkableCell(grid, sanctuaryFootprint);
        if (!startingCell) {
            return 0;
        }

        return this.countReachableCells(grid, startingCell, sanctuaryFootprint);
    }

    private resetVisitedCells(grid: Grid): void {
        for (const row of grid.cells) {
            for (const cell of row) {
                cell.visited = false;
            }
        }
    }

    private findFirstWalkableCell(grid: Grid, sanctuaryFootprint: Set<string>): Cell | null {
        const rowCount = SIZES.get(grid.size) ?? 0;
        for (let y = 0; y < rowCount; y++) {
            for (let x = 0; x < rowCount; x++) {
                const cell = grid.cells[y][x];
                if (cell.texture !== WALL && !sanctuaryFootprint.has(this.cellKey(x, y))) {
                    return cell;
                }
            }
        }
        return null;
    }

    private countReachableCells(grid: Grid, startingCell: Cell, sanctuaryFootprint: Set<string>): number {
        let reachableCellCount = 0;
        const queue: Cell[] = [startingCell];

        while (queue.length > 0) {
            const currentCell = queue.shift();
            if (!currentCell || currentCell.visited) {
                continue;
            }

            currentCell.visited = true;
            reachableCellCount++;
            this.bfsVisitCell(grid, currentCell, queue, sanctuaryFootprint);
        }

        return reachableCellCount;
    }

    private bfsVisitCell(grid: Grid, cell: Cell, queue: Cell[], sanctuaryFootprint: Set<string>): void {
        const x = cell.x;
        const y = cell.y;
        this.tryEnqueueNeighbor(grid, x, y - 1, queue, sanctuaryFootprint);
        this.tryEnqueueNeighbor(grid, x, y + 1, queue, sanctuaryFootprint);
        this.tryEnqueueNeighbor(grid, x + 1, y, queue, sanctuaryFootprint);
        this.tryEnqueueNeighbor(grid, x - 1, y, queue, sanctuaryFootprint);
    }

    private tryEnqueueNeighbor(grid: Grid, x: number, y: number, queue: Cell[], sanctuaryFootprint: Set<string>): void {
        if (!this.isValidCellPosition(grid, x, y)) {
            return;
        }

        const neighborCell = grid.cells[y][x];
        if (!neighborCell.visited && neighborCell.texture !== WALL && !sanctuaryFootprint.has(this.cellKey(x, y))) {
            queue.push(neighborCell);
        }
    }

    private isValidCellPosition(grid: Grid, x: number, y: number): boolean {
        if (x < 0 || y < 0) {
            return false;
        }
        const rowCount = SIZES.get(grid.size);
        if (rowCount) {
            if (x >= rowCount || y >= rowCount) {
                return false;
            }
        }
        return true;
    }

    private isAllDoorsValid(grid: Grid): boolean {
        const rowCount = SIZES.get(grid.size) ?? 0;
        for (let y = 0; y < rowCount; y++) {
            for (let x = 0; x < rowCount; x++) {
                const cell = grid.cells[y][x];
                if (cell.texture.includes('door')) {
                    const isEdge = y === 0 || x === 0 || y === rowCount - 1 || x === rowCount - 1;
                    if (isEdge) {
                        return false;
                    }
                    if (!this.isDoorBetweenWalls(grid, x, y)) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private isDoorBetweenWalls(grid: Grid, x: number, y: number): boolean {
        const topCell = grid.cells[y - 1][x];
        const bottomCell = grid.cells[y + 1][x];
        const rightCell = grid.cells[y][x + 1];
        const leftCell = grid.cells[y][x - 1];

        const isVerticalWalls = topCell.texture === WALL && bottomCell.texture === WALL;
        const isHorizontalTerrain = this.isCellTerrain(rightCell) && this.isCellTerrain(leftCell);
        if (isVerticalWalls && isHorizontalTerrain) {
            return true;
        }

        const isHorizontalWalls = rightCell.texture === WALL && leftCell.texture === WALL;
        const isVerticalTerrain = this.isCellTerrain(topCell) && this.isCellTerrain(bottomCell);
        if (isHorizontalWalls && isVerticalTerrain) {
            return true;
        }

        return false;
    }

    private isCellTerrain(cell: Cell): boolean {
        return cell.texture !== WALL && cell.texture !== DOOR_CLOSED && cell.texture !== DOOR_OPENED;
    }

    private isFlagPlacementValid(grid: Grid): boolean {
        for (const row of grid.cells) {
            for (const cell of row) {
                if (cell.object?.texture === FLAG && !this.isCellTerrain(cell)) {
                    return false;
                }
            }
        }

        return true;
    }

    private areAllSanctuariesAccessible(grid: Grid): boolean {
        const sanctuaryAnchors = this.getSanctuaryAnchors(grid);
        if (sanctuaryAnchors.length === 0) {
            return true;
        }

        const sanctuaryFootprint = this.getSanctuaryFootprint(grid);
        this.resetVisitedCells(grid);
        const startingCell = this.findFirstWalkableCell(grid, sanctuaryFootprint);
        if (!startingCell) return false;
        this.countReachableCells(grid, startingCell, sanctuaryFootprint);

        return sanctuaryAnchors.every((anchor) => {
            const footprint = [
                { x: anchor.x, y: anchor.y },
                { x: anchor.x + 1, y: anchor.y },
                { x: anchor.x, y: anchor.y + 1 },
                { x: anchor.x + 1, y: anchor.y + 1 },
            ];

            return footprint.some((tile) => {
                const adjacent = [
                    { x: tile.x + 1, y: tile.y },
                    { x: tile.x - 1, y: tile.y },
                    { x: tile.x, y: tile.y + 1 },
                    { x: tile.x, y: tile.y - 1 },
                ];

                return adjacent.some((candidate) => {
                    if (!this.isValidCellPosition(grid, candidate.x, candidate.y)) return false;
                    if (footprint.some((covered) => covered.x === candidate.x && covered.y === candidate.y)) return false;

                    const cell = grid.cells[candidate.y][candidate.x];
                    const isBlockedBySanctuary = sanctuaryFootprint.has(this.cellKey(candidate.x, candidate.y));
                    return !isBlockedBySanctuary && cell.texture !== WALL && cell.visited;
                });
            });
        });
    }

    private getSanctuaryAnchors(grid: Grid): Cell[] {
        const anchors: Cell[] = [];
        for (const row of grid.cells) {
            for (const cell of row) {
                if (cell.object?.texture.includes('sanctuary')) {
                    anchors.push(cell);
                }
            }
        }
        return anchors;
    }

    private getSanctuaryFootprint(grid: Grid): Set<string> {
        const footprint = new Set<string>();
        for (const anchor of this.getSanctuaryAnchors(grid)) {
            const coveredTiles = [
                { x: anchor.x, y: anchor.y },
                { x: anchor.x + 1, y: anchor.y },
                { x: anchor.x, y: anchor.y + 1 },
                { x: anchor.x + 1, y: anchor.y + 1 },
            ];

            for (const tile of coveredTiles) {
                if (this.isValidCellPosition(grid, tile.x, tile.y)) {
                    footprint.add(this.cellKey(tile.x, tile.y));
                }
            }
        }
        return footprint;
    }

    private cellKey(x: number, y: number): string {
        return `${x}:${y}`;
    }
}
