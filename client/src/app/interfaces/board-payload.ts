import { ObjectTexture } from '@app/constants/board.constants';
import { GridCoord } from '@common/game';

export const SPAWN = ObjectTexture.Spawn;
export const SANCTUARY_ATTACK = ObjectTexture.SanctuaryAttack;
export const SANCTUARY_HEALTH = ObjectTexture.SanctuaryHealth;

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
