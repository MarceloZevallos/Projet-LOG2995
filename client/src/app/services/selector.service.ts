import { Injectable } from '@angular/core';
import { SizeKey } from '@app/classes/grid';
import {
    OBJECT_DESCRIPTIONS,
    OBJECT_NAMES_ENGLISH,
    OBJECT_NAMES_FRENCH,
    TILE_DESCRIPTIONS,
    TILE_NAMES_ENGLISH,
    TILE_NAMES_FRENCH,
} from '@app/constants/consts';
import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { SelectorItem } from '@app/interfaces/selector-item';
import { GameObjects } from '@common/game';
import { Board } from '@app/interfaces/board';

@Injectable({
    providedIn: 'root',
})
export class SelectorService {
    tiles: SelectorTile[];
    objects: SelectorObject[];

    initItems(size: SizeKey) {
        this.tiles = [];
        for (let i = 0; i < TILE_NAMES_ENGLISH.length; ++i) {
            const path = `/assets/tiles/${TILE_NAMES_ENGLISH[i]}.png`;
            const texture = TILE_NAMES_ENGLISH[i];
            const textureDisplay = TILE_NAMES_FRENCH[i];
            const description = TILE_DESCRIPTIONS[i];

            const tile = new SelectorTile(path, texture, textureDisplay, description);
            this.tiles.push(tile);
        }

        this.objects = [];
        for (let i = 0; i < OBJECT_NAMES_ENGLISH.length; ++i) {
            const path = `/assets/objects/${OBJECT_NAMES_ENGLISH[i]}.png`;
            const texture = OBJECT_NAMES_ENGLISH[i];
            const textureDisplay = OBJECT_NAMES_FRENCH[i];
            const description = OBJECT_DESCRIPTIONS[i];

            const object = new SelectorObject(path, texture, textureDisplay, description, size);
            this.objects.push(object);
        }
    }

    deactivateItems() {
        this.tiles.forEach(tile => {
            tile.isActive = false;
        });
        this.objects.forEach(obj => {
            obj.isActive = false;
        });
    }

    getActiveItem(): SelectorItem | null {
        const activeObject = this.objects.find(obj => obj.isActive);
        if (activeObject) return activeObject;
        const activeTile = this.tiles.find(tile => tile.isActive);
        if (activeTile) return activeTile;
        return null;
    }

    isTile(item: SelectorItem | null): item is SelectorTile {
        return item instanceof SelectorTile;
    }

    reset(): void {
        this.deactivateItems();
    }

    initItemsEdit(board: Board, gameObjects: GameObjects): void {
        this.initItems(board.size);
        const cells = board.grid.cells;
        this.objects.forEach(obj => {
            const objPositions = gameObjects[obj.texture];
            if (objPositions) {
                objPositions.forEach(coord => {
                    const row = coord.row;
                    const col = coord.col;
                    obj.apply(cells[col][row]);
                });
            }
        });
    }
}
