import { Vec2 } from '@app/interfaces/vec2';
import { SelectorObject } from './selector-object';

export class Cell {
    static nextId = 0;

    texture: string;
    id: number;
    position: Vec2;
    path: string;
    object: SelectorObject | null;
    objectPath: string | null;
    visited: boolean;

    constructor(x: number, y: number) {
        this.texture = 'base';
        this.id = Cell.nextId++;
        this.position = { x, y };
        this.path = `/assets/tiles/${this.texture}.png`;
        this.object = null;
        this.objectPath = null;
        this.visited = false;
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
        this.path = `/assets/tiles/${this.texture}.png`;
    }

    updateObject(obj: SelectorObject) {
        this.object = obj;
        this.objectPath = `/assets/objects/${this.object.texture}.png`;
    }

    resetObject() {
        if (this.object) this.object.placedAmount -= 1;
        this.object = null;
        this.objectPath = null;
    }

    resetTile() {
        this.updateTexture('base');
    }
}