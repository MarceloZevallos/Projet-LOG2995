import { Injectable } from "@angular/core";
import { SelectorObject } from "@app/classes/selector-object";
import { SelectorTile } from "@app/classes/selector-tile";
import { SelectorItem } from "@app/interfaces/selector-item";

let TILE_NAMES_ENGLISH = ["wall", "water", "ice"];
let TILE_NAMES_FRENCH = ["Mur", "Eau", "Glace"];
let TILE_DESCRIPTIONS = [
    "Bloque le chemin", // Wall
    "Ralentit le déplacement", // Water
    "Permet de se déplacer sans coût" // Ice
]

let OBJECT_NAMES_ENGLISH = ["spawn"];
let OBJECT_NAMES_FRENCH = ["Point de départ"];
let OBJECT_DESCRIPTIONS = [
    "Point de départ" // Spawn Point
]

@Injectable({
    providedIn: 'root',
})
export class SelectorService {
    tiles: SelectorTile[];
    objects: SelectorObject[];

    initItems(size: string) {
        this.tiles = [];
        for (let i in TILE_NAMES_ENGLISH) {
            let path = `/assets/tiles/${TILE_NAMES_ENGLISH[i]}.png`;
            let texture = TILE_NAMES_ENGLISH[i];
            let textureDisplay = TILE_NAMES_FRENCH[i];
            let description = TILE_DESCRIPTIONS[i];

            let tile = new SelectorTile(path, texture, textureDisplay, description);
            this.tiles.push(tile);
        }

        this.objects = [];for (let i in OBJECT_NAMES_ENGLISH) {
            let path = `/assets/objects/${OBJECT_NAMES_ENGLISH[i]}.png`;
            let texture = OBJECT_NAMES_ENGLISH[i];
            let textureDisplay = OBJECT_NAMES_FRENCH[i];
            let description = OBJECT_DESCRIPTIONS[i];

            let object = new SelectorObject(path, texture, textureDisplay, description, size);
            this.objects.push(object);
        }
    }

    deactivateItems() {
        this.tiles.forEach(tile => tile.isActive = false);
        this.objects.forEach(obj => obj.isActive = false);
    }

    getActiveItem(): SelectorItem | null {
        for (let obj of this.objects){
            if (obj.isActive)
                return obj
        }
        for (let tile of this.tiles) {
            if (tile.isActive)
                return tile;
        }
        return null;
    }
}
