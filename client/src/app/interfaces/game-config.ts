import { GameMode, Size, SizeId } from '@app/constants/board.constants';

export interface GameConfig {
    mode: GameMode;
    size: Size;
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
        gridSize: SizeId.Small,
        maxPlayers: 2,
        minPlayers: 2,
        cells: SizeId.Small * SizeId.Small,
    },
    medium: {
        name: 'Moyen',
        gridSize: SizeId.Medium,
        maxPlayers: 4,
        minPlayers: 2,
        cells: SizeId.Medium * SizeId.Medium,
    },
    large: {
        name: 'Grand',
        gridSize: SizeId.Large,
        maxPlayers: 6,
        minPlayers: 2,
        cells: SizeId.Large * SizeId.Large,
    },
};
