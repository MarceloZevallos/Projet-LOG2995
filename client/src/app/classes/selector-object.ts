import { SelectorItem } from '@app/interfaces/selector-item';
import { TERRAIN } from '@app/constants/board.constants';
import { Cell } from './cell';
import { SizeKey } from './grid';
import { SPAWN } from '@app/interfaces/board-payload';

const SPAWN_AMOUNT_SMALL = 2;
const SPAWN_AMOUNT_MEDIUM = SPAWN_AMOUNT_SMALL + SPAWN_AMOUNT_SMALL;
const SPAWN_AMOUNT_LARGE = SPAWN_AMOUNT_SMALL + SPAWN_AMOUNT_MEDIUM;

export const SPAWN_AMOUNTS = new Map<SizeKey, number>([
    ['Small', SPAWN_AMOUNT_SMALL],
    ['Medium', SPAWN_AMOUNT_MEDIUM],
    ['Large', SPAWN_AMOUNT_LARGE],
]);

export class SelectorObject implements SelectorItem {
    path: string;
    textureDisplay: string;
    texture: string;
    description: string;
    isActive: boolean;
    maxAmount: number;
    placedAmount: number;

    constructor(path: string, texture: string, textureDisplay: string, description: string, gridSize: SizeKey) {
        this.path = path;
        this.texture = texture;
        this.textureDisplay = textureDisplay;
        this.description = description;
        this.isActive = false;
        this.placedAmount = 0;
        if (texture === SPAWN)
            this.maxAmount = SPAWN_AMOUNTS.get(gridSize) ?? 0;
    }

    apply(cell: Cell): void {
        const maxAmountReached = this.placedAmount >= this.maxAmount;
        if (!maxAmountReached && !cell.object && TERRAIN.includes(cell.texture)) {
            cell.updateObject(this);
            this.placedAmount++;
        }
    }

    reset(): void {
        this.placedAmount = 0;
    }
}
