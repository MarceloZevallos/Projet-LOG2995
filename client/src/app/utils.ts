import { GAME_SIZES } from '@app/interfaces/game-config';

const HEX_RADIX = 16;
const RANDOM_SLICE_START = 2;
const RANDOM_SLICE_END = 10;

export function getSizeLabel(size: number): string {
    if (size === GAME_SIZES.small.gridSize) {
        return GAME_SIZES.small.name;
    } else if (size === GAME_SIZES.medium.gridSize) {
        return GAME_SIZES.medium.name;
    } else if (size === GAME_SIZES.large.gridSize) {
        return GAME_SIZES.large.name;
    }
    return 'Inconnue';
}

export function generateUserId(prefix = 'user'): string {
    const cryptoApi = globalThis.crypto;
    if (cryptoApi?.randomUUID) {
        return cryptoApi.randomUUID();
    }

    const timestampPart = Date.now().toString(HEX_RADIX);
    const randomPart = Math.random().toString(HEX_RADIX).slice(RANDOM_SLICE_START, RANDOM_SLICE_END);
    return `${prefix}-${timestampPart}-${randomPart}`;
}

