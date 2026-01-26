import { SelectorItem } from '@app/interfaces/selector-item';
import { Cell } from './cell';

export class SelectorObject implements SelectorItem {
    path: string;
    textureDisplay: string;
    texture: string;
    description: string;
    isActive: boolean;
    maxAmount: number;

    constructor(path: string, texture: string, textureDisplay: string, description: string, gridSize: string) {
        this.path = path;
        this.texture = texture;
        this.textureDisplay = textureDisplay;
        this.description = description;
        this.isActive = false;
        if (gridSize === 'small')
            this.maxAmount = 2;
        else if (gridSize === 'medium')
            this.maxAmount = 4;
        else
            this.maxAmount = 6;

    }

    apply(cell: Cell): void {
        cell.updateObject(this.texture);
    }
}
