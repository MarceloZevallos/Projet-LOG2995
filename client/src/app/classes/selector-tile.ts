import { SelectorItem } from '@app/interfaces/selector-item';
import { TERRAIN } from '@app/constants/board.constants';
import { Cell } from './cell';

const DOOR_OPPOSITE_TEXTURE: Map<string, string> = new Map<string, string> ([
    ['door-closed', 'door-opened'],
    ['door-opened', 'door-closed'],
]);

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
        if (cell.texture.includes('door') && this.texture.includes('door')) {
            const opositeTexture = DOOR_OPPOSITE_TEXTURE.get(cell.texture) ?? '';
            cell.updateTexture(opositeTexture);
            return;
        }
        cell.updateTexture(this.texture);
    }
}
