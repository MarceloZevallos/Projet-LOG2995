export const SPAWN = 'spawn';

export type ObjectsPayload = {
    spawn: { row: number; col: number }[];
};

export type BoardPayload = {
    name: string;
    description: string;
    size: number;
    mode: number;
    grid: number[][];
    objects: ObjectsPayload;
    previewImage: string;
};
