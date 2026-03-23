import { ObjectTexture, TileTexture } from './board.constants';

export interface PaletteDefinition {
    texture: string;
    textureDisplay: string;
    description: string;
}

export const TILE_DEFINITIONS: PaletteDefinition[] = [
    {
        texture: TileTexture.Wall,
        textureDisplay: 'Mur',
        description: 'Bloque le chemin',
    },
    {
        texture: TileTexture.Water,
        textureDisplay: 'Eau',
        description: 'Ralentit le deplacement',
    },
    {
        texture: TileTexture.Ice,
        textureDisplay: 'Glace',
        description: 'Permet de se deplacer sans cout',
    },
];

export const OBJECT_DEFINITIONS: PaletteDefinition[] = [
    {
        texture: ObjectTexture.Spawn,
        textureDisplay: 'Point de depart',
        description: 'Point de depart',
    },
];
