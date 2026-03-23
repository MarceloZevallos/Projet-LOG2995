import { Injectable } from '@angular/core';
import { SizeKey } from '@app/classes/grid';
import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { OBJECT_DEFINITIONS, TILE_DEFINITIONS } from '@app/constants/editor-palette.constants';
import { Board } from '@app/interfaces/board';
import { SelectorItem } from '@app/interfaces/selector-item';
import { GameObjects } from '@common/game';

@Injectable({
    providedIn: 'root',
})
export class SelectorService {
    tiles: SelectorTile[];
    objects: SelectorObject[];

    initItems(size: SizeKey) {
        this.tiles = [];
        for (const tileDefinition of TILE_DEFINITIONS) {
            const path = `assets/tiles/${tileDefinition.texture}.png`;
            const tile = new SelectorTile(path, tileDefinition.texture, tileDefinition.textureDisplay, tileDefinition.description);
            this.tiles.push(tile);
        }

        this.objects = [];
        for (const objectDefinition of OBJECT_DEFINITIONS) {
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

    initItemsEdit(board: Board, gameObjects: GameObjects): void {
        this.initItems(board.size);
        const cells = board.grid.cells;
        this.objects.forEach((objectItem) => {
            const objectPositions = gameObjects[objectItem.texture];
            if (objectPositions) {
                objectPositions.forEach((coord) => {
                    const row = coord.row;
                    const col = coord.col;
                    objectItem.apply(cells[col][row]);
                });
            }
        });
    }
}
