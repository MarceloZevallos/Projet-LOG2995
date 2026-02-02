export type TileType = 'terrain' | 'wall';
export type ObjectType = 'spawn' | 'none';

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
    selectedTool: 'terrain' | 'wall' | 'spawn';
    spawnCount: number;
    maxSpawns: number;
}
