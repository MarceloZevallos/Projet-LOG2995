export const DEFAULT_WIDTH = 200;
export const DEFAULT_HEIGHT = 200;

export enum MouseButton {
    Left = 0,
    Middle = 1,
    Right = 2,
    Back = 3,
    Forward = 4,
}

export const MAX_TIME = 60;

export const MATERIAL_PREBUILT_THEMES = [
    {
        value: 'indigo-pink-theme',
        label: 'Indigo & Pink',
    },
    {
        value: 'deeppurple-amber-theme',
        label: 'Deep Purple & Amber',
    },
    {
        value: 'pink-bluegrey-theme',
        label: 'Pink & Blue-grey',
    },
    {
        value: 'purple-green-theme',
        label: 'Purple & Green',
    },
];

export const MATERIAL_DEFAULT_PREBUILT_THEME = MATERIAL_PREBUILT_THEMES[0];

export const PAYLOAD_VALUE = 10;

export const MAX_LENGTH_NAME = 50;
export const MAX_LENGTH_DESCRIPTION = 500;
export const CREATE_GAME_MAX_NAME_LENGTH = 32;
export const CREATE_GAME_MAX_DESCRIPTION_LENGTH = 140;
export const CREATE_GAME_MIN_NAME_LENGTH = 2;
export const TILE_WATER = 3;
export const MIN_SPAWNS = 2;
export const MAX_SPAWNS = 4;
export const PREVIEW_SCALE = 8;

export const NOT_FOUND = 404;
export const CONFLICT = 409;

export const SMALL_SIZE = 10;
export const MEDIUM_SIZE = 15;
export const LARGE_SIZE = 20;

export const BONUS_VIE = 8;
export const BONUS_RAPIDITE = 6;
export const RANDOM_THRESHOLD = 0.5;
export const BASE_ATTACK = 4;
export const BASE_DEFENSE = 4;
export const DICE_D4 = 4;
export const DICE_D6 = 6;

export const TILE_NAMES_ENGLISH = ['wall', 'water', 'ice'];
export const TILE_NAMES_FRENCH = ['Mur', 'Eau', 'Glace'];
export const TILE_DESCRIPTIONS = [
    'Bloque le chemin', // Wall
    'Ralentit le déplacement', // Water
    'Permet de se déplacer sans coût', // Ice
];

export const OBJECT_NAMES_ENGLISH = ['spawn'];
export const OBJECT_NAMES_FRENCH = ['Point de départ'];
export const OBJECT_DESCRIPTIONS = [
    'Point de départ', // Spawn Point
];
