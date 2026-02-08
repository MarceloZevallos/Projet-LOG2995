import { LARGE_SIZE, MEDIUM_SIZE, SMALL_SIZE } from '@app/constants/consts';

export interface GameConfig {
    mode: 'classic' | 'ctf';
    size: 'Small' | 'Medium' | 'Large';
    id?: string; 
}

export interface GameSize {
    name: string;
    gridSize: number;
    maxPlayers: number;
    minPlayers: number;
    cells: number;
}

export const GAME_SIZES: Record<string, GameSize> = {
    small: {
        name: 'Petit',
        gridSize: SMALL_SIZE,
        maxPlayers: 2,
        minPlayers: 2,
        cells: SMALL_SIZE * SMALL_SIZE,
    },
    medium: {
        name: 'Moyen',
        gridSize: MEDIUM_SIZE,
        maxPlayers: 4,
        minPlayers: 2,
        cells: MEDIUM_SIZE * MEDIUM_SIZE,
    },
    large: {
        name: 'Grand',
        gridSize: LARGE_SIZE,
        maxPlayers: 6,
        minPlayers: 2,
        cells: LARGE_SIZE * LARGE_SIZE,
    },
};
