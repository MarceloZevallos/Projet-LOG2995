import { Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid, SizeKey } from '@app/classes/grid';
import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { DOOR_CLOSED, DOOR_OPENED, WALL } from '@app/constants/board-mapping.constants';
import { ObjectTexture, SizeId } from '@app/constants/board.constants';
import { OBJECT_DEFINITIONS, TILE_DEFINITIONS } from '@app/constants/editor-palette.constants';
import { Board } from '@app/interfaces/board';
import { SelectorItem } from '@app/interfaces/selector-item';
import { GameObjects } from '@common/game';
import { GameMode } from '@common/party';

@Injectable({
    providedIn: 'root',
})
export class SelectorService {
    tiles: SelectorTile[];
    objects: SelectorObject[];

    initItems(size: SizeKey, mode: GameMode) {
        this.tiles = [];
        for (const tileDefinition of TILE_DEFINITIONS) {
            const path = `assets/tiles/${tileDefinition.texture}.png`;
            const tile = new SelectorTile(path, tileDefinition.texture, tileDefinition.textureDisplay, tileDefinition.description);
            this.tiles.push(tile);
        }

        this.objects = [];
        for (const objectDefinition of OBJECT_DEFINITIONS) {
            const isFlag = objectDefinition.texture === ObjectTexture.Flag;
            const isCtf = mode === GameMode.Ctf;
            if (!isFlag || isCtf) {
                const path = `assets/objects/${objectDefinition.texture}.png`;
                const object = new SelectorObject(
                    path,
                    objectDefinition.texture,
                    objectDefinition.textureDisplay,
                    objectDefinition.description,
                    size,
                );
                this.objects.push(object);
            }
        }
    }

    deactivateItems() {
        this.tiles.forEach(tile => {
            tile.isActive = false;
        });
        this.objects.forEach(objectItem => {
            objectItem.isActive = false;
        });
    }

    getActiveItem(): SelectorItem | null {
        const activeObject = this.objects.find((objectItem) => objectItem.isActive);
        if (activeObject) return activeObject;
        const activeTile = this.tiles.find(tile => tile.isActive);
        if (activeTile) return activeTile;
        return null;
    }

    isTile(item: SelectorItem | null): item is SelectorTile {
        return item instanceof SelectorTile;
    }

    initItemsEdit(board: Board, gameObjects: GameObjects, mode: GameMode): void {
        this.initItems(board.size, mode);
        const cells = board.grid.cells;
        this.objects.forEach((objectItem) => {
            const objectKey = this.getObjectKey(objectItem.texture);
            const objectPositions = objectKey ? gameObjects[objectKey] : undefined;
            if (objectPositions) {
                objectPositions.forEach((coord) => {
                    const row = coord.row;
                    const col = coord.col;
                    objectItem.apply(cells[col][row]);
                });
            }
        });
    }

    private getObjectKey(texture: string): keyof GameObjects | null {
        if (texture === ObjectTexture.Spawn) return 'spawn';
        if (texture === ObjectTexture.Flag) return 'flag';
        if (texture === ObjectTexture.SanctuaryAttack) return 'attackSanctuaries';
        if (texture === ObjectTexture.SanctuaryHealth) return 'healthSanctuaries';
        return null;
    }

    isValidSanctuaryPosition(cell: Cell, grid: Grid): boolean {
        const rows = SizeId[grid.size];
        if (this.isLastCell(cell, rows)) return false;

        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;

                if (this.isInvalidSanctuaryNeighbor(grid, cell, dx, dy, rows)) return false;
            }
        }
        return true;
    }

    private isInvalidSanctuaryNeighbor(grid: Grid, cell: Cell, dx: number, dy: number, rows: number): boolean {
        const newX = cell.x + dx;
        const newY = cell.y + dy;
        if (this.isOutOfBounds(newX, newY, rows)) return false;

        const currentCell = grid.cells[newY][newX];
        if (currentCell.objectPath?.includes('sanctuary')) return true;
        if (this.shouldCheckTerrainObstacle(dx, dy)) {
            return this.isBlockingTerrain(currentCell) || currentCell.object !== null;
        }
        return false;
    }

    private isOutOfBounds(x: number, y: number, rows: number): boolean {
        return x < 0 || y < 0 || x >= rows || y >= rows;
    }

    private isLastCell(cell: Cell, rows: number): boolean {
        return cell.x === rows - 1 || cell.y === rows - 1;
    }

    private isBlockingTerrain(cell: Cell): boolean {
        return cell.texture === WALL || cell.texture === DOOR_CLOSED || cell.texture === DOOR_OPENED;
    }

    private shouldCheckTerrainObstacle(dx: number, dy: number): boolean {
        return dx >= 0 && dy >= 0;
    }

    removeSanctuary(cell: Cell, grid: Grid): void {
        for (let dx = -1; dx <= 0; ++dx) {
            for (let dy = -1; dy <= 0; ++dy) {
                const newX = cell.x + dx;
                const newY = cell.y + dy;
                if (newX < 0 || newY < 0 || newY >= grid.cells.length || newX >= grid.cells[newY].length) {
                    continue;
                }

                const currentCell = grid.cells[newY][newX];
                if (currentCell.object?.texture.includes('sanctuary'))
                    currentCell.resetObject();
            }
        }
    }
}
