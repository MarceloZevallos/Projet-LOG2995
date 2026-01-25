export interface GameConfig {
    mode: 'classic' | 'ctf';
    size: 'small' | 'medium' | 'large';
    id?: string; 
}

export interface GameSize {
    name: string;
    gridSize: number;
    maxPlayers: number;
    minPlayers: number;
    cells: number;
}

export const GAME_SIZES: Record<'small' | 'medium' | 'large', GameSize> = {
    small: {
        name: 'Petit',
        gridSize: 10,
        maxPlayers: 2,
        minPlayers: 2,
        cells: 100,
    },
    medium: {
        name: 'Moyen',
        gridSize: 15,
        maxPlayers: 4,
        minPlayers: 2,
        cells: 225,
    },
    large: {
        name: 'Grand',
        gridSize: 20,
        maxPlayers: 6,
        minPlayers: 2,
        cells: 400,
    },
};
