import { BASE, DOOR_OPENED, ICE, WATER } from '@app/constants/board-mapping.constants';
import { Vec2 } from '@app/interfaces/vec2';
import { SelectorObject } from './selector-object';

export interface CellClickEvent {
    cell: Cell;
    event: MouseEvent;
}

export type CellAvatarAnimationState = 'idle' | 'walking';

export class Cell {
    private static nextId = 0;

    texture: string;
    id: number;
    path: string;
    object: SelectorObject | null;
    objectPath: string | null;
    visited: boolean;
    isAvatar: boolean;
    avatarPath: string;
    avatarAnimation: CellAvatarAnimationState | null;
    isReachable: boolean;
    isUnusedSpawnPoint: boolean;
    private readonly _position: Vec2;

    constructor(x: number, y: number) {
        this.texture = BASE;
        this.id = Cell.nextId++;
        this._position = { x, y };
        this.path = `assets/tiles/${this.texture}.png`;
        this.object = null;
        this.objectPath = null;
        this.visited = false;
        this.isAvatar = false;
        this.avatarPath = '';
        this.avatarAnimation = null;
        this.isReachable = false;
        this.isUnusedSpawnPoint = false;
    }

    static resetNextId(startAt = 0): void {
        if (!Number.isInteger(startAt) || startAt < 0) {
            throw new Error('Cell next id must be a non-negative integer');
        }
        Cell.nextId = startAt;
    }

    get x(): number {
        return this._position.x;
    }

    set x(newX: number) {
        if (!Number.isInteger(newX) || newX < 0) {
            throw new Error('Cell x must be a non-negative integer');
        }
        this._position.x = newX;
    }

    get y(): number {
        return this._position.y;
    }

    set y(newY: number) {
        if (!Number.isInteger(newY) || newY < 0) {
            throw new Error('Cell y must be a non-negative integer');
        }
        this._position.y = newY;
    }

    get position(): Readonly<Vec2> {
        return this._position;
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
        this.avatarPath = '';
        this.avatarAnimation = null;
        this.isReachable = false;
    }


    placeAvatar(path: string | null, animation: CellAvatarAnimationState = 'idle') {
        this.isAvatar = !!path;
        this.avatarPath = path ?? '';
        this.avatarAnimation = path ? animation : null;
        this.isReachable = false;
    }


    resetObject() {
        if (this.object) this.object.placedAmount -= 1;
        this.object = null;
        this.objectPath = null;
        this.isAvatar = false;
        this.avatarPath = '';
        this.avatarAnimation = null;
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
            case DOOR_OPENED:
                return 1;
            default:
                return 1;
        }
    }

    setReachable(): void {
        this.isReachable = true;
    }

    hasSanctuary(): boolean {
        return (this.object && this.object.texture.includes('sanctuary')) ?? false;
    }
}
