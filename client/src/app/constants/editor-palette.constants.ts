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
        description: 'Ralentit le déplacement',
    },
    {
        texture: TileTexture.Ice,
        textureDisplay: 'Glace',
        description: 'Permet de se déplacer sans coût',
    },
    {
        texture: TileTexture.DoorClosed,
        textureDisplay: 'Porte',
        description: 'Permet de temporairement bloquer le chemin',
    },
];

export const OBJECT_DEFINITIONS: PaletteDefinition[] = [
    {
        texture: ObjectTexture.Spawn,
        textureDisplay: 'Point de départ',
        description: 'Point de départ du joueur',
    },
    {
        texture: ObjectTexture.Flag,
        textureDisplay: 'Drapeau',
        description: 'Ramenez-le à votre point de départ pour gagner',
    },
    {
        texture: ObjectTexture.SanctuaryAttack,
        textureDisplay: 'Sanctuaire d\'attaque',
        description: 'Donne un bonus d\'attaque',
    },
    {
        texture: ObjectTexture.SanctuaryHealth,
        textureDisplay: 'Sanctuaire de vie',
        description: 'Donne un bonus de vie',
    },
];
