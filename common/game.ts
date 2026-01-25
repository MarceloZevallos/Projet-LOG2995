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
    lastModified?: Date;
}
