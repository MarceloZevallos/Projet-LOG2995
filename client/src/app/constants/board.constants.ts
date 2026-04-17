export const MAX_FLAG_COUNT = 1;

export enum GameMode {
    Classic = 'classic',
    Ctf = 'ctf',
}

export enum TileTexture {
    Base = 'base',
    Water = 'water',
    Ice = 'ice',
    Wall = 'wall',
    DoorClosed = 'door-closed',
    DoorOpened = 'door-opened',
}

export enum ObjectTexture {
    Spawn = 'spawn',
    Flag = 'flag',
    SanctuaryAttack = 'sanctuary-attack',
    SanctuaryHealth = 'sanctuary-health',
}

export enum Size {
    Small = 'Small',
    Medium = 'Medium',
    Large = 'Large',
}

export enum SizeId {
    Small = 10,
    Medium = 15,
    Large = 20,
}

export enum ModeId {
    Classic = 1,
    Ctf = 2,
}

export enum TileId {
    Base = 0,
    Water = 1,
    Ice = 2,
    Wall = 3,
    DoorClosed = 4,
    DoorOpened = 5,
}

export const TERRAIN: readonly string[] = [TileTexture.Base, TileTexture.Water, TileTexture.Ice];


