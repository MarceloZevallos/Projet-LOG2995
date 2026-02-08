import { SelectorItem } from '@app/interfaces/selector-item';
import { TERRAIN } from '@app/constants/board.constants';
import { Cell } from './cell';

export class SelectorTile implements SelectorItem {
    path: string;
    texture: string;
    textureDisplay: string;
    description: string;
    isActive: boolean;

    constructor(path: string, texture: string, textureDisplay: string, description: string) {
        this.path = path;
        this.texture = texture;
        this.textureDisplay = textureDisplay;
        this.description = description;
        this.isActive = false;
    }

    apply(cell: Cell): void {
        if (cell.object && !TERRAIN.includes(this.texture)) {
            cell.resetObject();
        }
        cell.updateTexture(this.texture);
    }
}
