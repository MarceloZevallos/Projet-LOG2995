import { BASE, ICE, WATER } from '@app/constants/board-mapping.constants';
import { Vec2 } from '@app/interfaces/vec2';
import { SelectorObject } from './selector-object';

export interface CellClickEvent {
    cell: Cell;
    event: MouseEvent;
}

export class Cell {
    static nextId = 0;

    texture: string;
    id: number;
    position: Vec2;
    path: string;
    object: SelectorObject | null;
    objectPath: string | null;
    visited: boolean;
    isAvatar: boolean;
    avatarPath: string;
    isReachable: boolean;
    isUnusedSpawnPoint: boolean;

    constructor(x: number, y: number) {
        this.texture = BASE;
        this.id = Cell.nextId++;
        this.position = { x, y };
        this.path = `assets/tiles/${this.texture}.png`;
        this.object = null;
        this.objectPath = null;
        this.visited = false;
        this.isAvatar = false;
        this.avatarPath = '';
        this.isReachable = false;
        this.isUnusedSpawnPoint = false;
    }

    get x(): number {
        return this.position.x;
    }

    set x(newX: number) {
        this.position.x = newX;
    }

    get y(): number {
        return this.position.y;
    }

    set y(newY: number) {
        this.position.y = newY;
    }

    updateTexture(texture: string) {
        this.texture = texture;
        this.path = `assets/tiles/${this.texture}.png`;
    }

    updateObject(selectorObject: SelectorObject | null) {
        this.object = selectorObject;
        if (this.object) this.objectPath = `assets/objects/${this.object.texture}.png`;
        else this.objectPath = null;
        this.isAvatar = false;
        this.isReachable = false;
    }


    placeAvatar(path: string | null) {
        this.objectPath = path;
        this.isAvatar = true;
        this.isReachable = false;
    }


    resetObject() {
        if (this.object) this.object.placedAmount -= 1;
        this.object = null;
        this.objectPath = null;
    }

    resetTile() {
        this.updateTexture(BASE);
    }

    getMovementCost(): number {
        switch (this.texture) {
            case BASE:
                return 1;
            case WATER:
                return 2;
            case ICE:
                return 0;
            default:
                return 1;
        }
    }

    setReachable(): void {
        this.isReachable = true;
    }

}
