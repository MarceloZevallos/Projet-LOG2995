import { ObjectTexture } from '@app/constants/board.constants';
import { GridCoord } from '@common/game';

export const SPAWN = ObjectTexture.Spawn;

export interface ObjectsPayload {
    spawn: GridCoord[];
}

export interface BoardPayload {
    name: string;
    description: string;
    size: number;
    mode: number;
    grid: number[][];
    objects: ObjectsPayload;
    previewImage: string;
}
