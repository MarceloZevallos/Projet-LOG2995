export enum GameMode {
    Classic = 'classic',
    Ctf = 'ctf',
}

export enum TileTexture {
    Base = 'base',
    Water = 'water',
    Ice = 'ice',
    Wall = 'wall',
}

export enum ObjectTexture {
    Spawn = 'spawn',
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
}

export const TERRAIN: readonly string[] = [TileTexture.Base, TileTexture.Water, TileTexture.Ice];
