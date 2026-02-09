import { SelectorItem } from '@app/interfaces/selector-item';
import { TERRAIN } from '@app/constants/board.constants';
import { Cell } from './cell';
import { SIZES, SizeKey } from './grid';
import { SPAWN } from '@app/interfaces/board-payload';
import { getSpawnLimitsByGridSize } from '@app/services/spawn-limits';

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
        if (texture === SPAWN) {
            const gridSizeValue = SIZES.get(gridSize) ?? 0;
            const limits = getSpawnLimitsByGridSize(gridSizeValue);
            this.maxAmount = limits.max;
        } else {
            this.maxAmount = 0;
        }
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
