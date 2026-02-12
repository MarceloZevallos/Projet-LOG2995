import { Cell } from '@app/classes/cell';

export interface SelectorItem {
    path: string;
    texture: string;
    textureDisplay: string;
    description: string;
    isActive: boolean;

    apply(cell: Cell): void;
}