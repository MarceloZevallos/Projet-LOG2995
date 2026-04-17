export enum TileType {
    Terrain = 'terrain',
    Wall = 'wall',
}

export enum ObjectType {
    Spawn = 'spawn',
    Flag = 'flag',
    None = 'none',
}

export enum SelectedTool {
    Terrain = 'terrain',
    Wall = 'wall',
    Spawn = 'spawn',
    Flag = 'flag',
}

export interface Tile {
    type: TileType;
    object?: ObjectType;
}

export interface GridCell {
    tile: Tile;
    x: number;
    y: number;
}

export interface GameGrid {
    size: number;
    cells: Tile[][];
}

export interface GameState {
    grid: GameGrid;
    selectedTool: SelectedTool;
    spawnCount: number;
    maxSpawns: number;
}
