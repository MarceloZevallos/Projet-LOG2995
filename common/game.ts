import { BuffType } from "./player";

export interface GridCoord {
    row: number;
    col: number;
}

export interface GameObjects {
    [key: string]: GridCoord[] | undefined;
    spawn: GridCoord[];
    flag?: GridCoord[];
    attackSanctuaries?: GridCoord[];
    healthSanctuaries?: GridCoord[];
}

export interface Sanctuary {
    pos: GridCoord;
    type: BuffType;
}

export interface Game {
    name: string;
    description: string;
    size: number;
    mode: number;
    grid: number[][];
    listIndex: number;
    deletedAt?: Date;
    isHidden: boolean;
    _id?: string;
    lastModified: Date;
    objects?: GameObjects;
    previewImage: string;
}
