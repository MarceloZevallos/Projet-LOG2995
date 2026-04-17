import { FLAG, SPAWN } from '@app/constants/board-mapping.constants';
import { MAX_FLAG_COUNT, TERRAIN } from '@app/constants/board.constants';
import { SelectorItem } from '@app/interfaces/selector-item';
import { getSanctuaryLimitsByGridSize, getSpawnLimitsByGridSize } from '@app/services/board/object-limits';
import { Cell } from './cell';
import { SIZES, SizeKey } from './grid';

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
            const spawnLimits = getSpawnLimitsByGridSize(gridSizeValue);
            this.maxAmount = spawnLimits.max;
        } else if (texture === FLAG) {
            this.maxAmount = MAX_FLAG_COUNT;
        } else if (texture.includes('sanctuary')) {
            const gridSizeValue = SIZES.get(gridSize) ?? 0;
            const limit = getSanctuaryLimitsByGridSize(gridSizeValue);
            this.maxAmount = limit;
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
}
