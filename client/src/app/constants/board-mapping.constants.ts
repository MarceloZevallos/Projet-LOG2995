import { SizeKey } from '@app/classes/grid';
import { GameMode, ModeId, ObjectTexture, Size, SizeId, TileId, TileTexture } from './board.constants';

export const BASE = TileTexture.Base;
export const WATER = TileTexture.Water;
export const ICE = TileTexture.Ice;
export const WALL = TileTexture.Wall;
export const DOOR_CLOSED = TileTexture.DoorClosed;
export const DOOR_OPENED = TileTexture.DoorOpened;
export const SPAWN = ObjectTexture.Spawn;
export const FLAG = ObjectTexture.Flag;

export const SIZE_IDS: Record<SizeKey, SizeId> = {
    [Size.Small]: SizeId.Small,
    [Size.Medium]: SizeId.Medium,
    [Size.Large]: SizeId.Large,
};

export const SIZE_ID_TO_STRING: Map<number, SizeKey> = new Map<number, SizeKey>([
    [SizeId.Small, Size.Small],
    [SizeId.Medium, Size.Medium],
    [SizeId.Large, Size.Large],
]);

export const MODE_IDS: Record<GameMode, ModeId> = {
    [GameMode.Classic]: ModeId.Classic,
    [GameMode.Ctf]: ModeId.Ctf,
};

export const MODE_ID_TO_STRING: Map<number, GameMode> = new Map<number, GameMode>([
    [ModeId.Classic, GameMode.Classic],
    [ModeId.Ctf, GameMode.Ctf],
]);

export const TILE_IDS: Record<TileTexture, TileId> = {
    [BASE]: TileId.Base,
    [WATER]: TileId.Water,
    [ICE]: TileId.Ice,
    [WALL]: TileId.Wall,
    [DOOR_CLOSED]: TileId.DoorClosed,
    [DOOR_OPENED]: TileId.DoorOpened,
};

export const TILE_ID_TO_NAME: Map<number, TileTexture> = new Map<number, TileTexture>([
    [TileId.Base, BASE],
    [TileId.Water, WATER],
    [TileId.Ice, ICE],
    [TileId.Wall, WALL],
    [TileId.DoorClosed, DOOR_CLOSED],
    [TileId.DoorOpened, DOOR_OPENED],
]);

export const BASE_COLOR = '#6dbf4b';
export const WATER_COLOR = '#4aa3df';
export const ICE_COLOR = '#f0f0f0';
export const WALL_COLOR = '#3b3b3b';

export const PREVIEW_IMAGE_SCALE = 8;
export const PREVIEW_OBJECT_SIZE_RATIO = 0.6;
