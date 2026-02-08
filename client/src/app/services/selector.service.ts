import { Injectable } from '@angular/core';
import { SizeKey } from '@app/classes/grid';
import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { SelectorItem } from '@app/interfaces/selector-item';

const TILE_NAMES_ENGLISH = ['wall', 'water', 'ice'];
const TILE_NAMES_FRENCH = ['Mur', 'Eau', 'Glace'];
const TILE_DESCRIPTIONS = [
    'Bloque le chemin', // Wall
    'Ralentit le déplacement', // Water
    'Permet de se déplacer sans coût', // Ice
];

const OBJECT_NAMES_ENGLISH = ['spawn'];
const OBJECT_NAMES_FRENCH = ['Point de départ'];
const OBJECT_DESCRIPTIONS = [
    'Point de départ', // Spawn Point
];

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
}
