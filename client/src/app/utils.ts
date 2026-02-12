import { GAME_SIZES } from '@app/interfaces/game-config';

export function getSizeLabel(size: number): string {
    if (size === GAME_SIZES.small.gridSize) {
        return GAME_SIZES.small.name;
    } else if (size === GAME_SIZES.medium.gridSize) {
        return GAME_SIZES.medium.name;
    } else if (size === GAME_SIZES.large.gridSize) {
        return GAME_SIZES.large.name;
    }
    alert('Taille de jeu inconnue: ');
    return 'Inconnue';
}