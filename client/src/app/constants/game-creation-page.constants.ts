export const RANDOM_THRESHOLD = 0.5;
export const BASE_ATTACK = 4;
export const BASE_DEFENSE = 4;
export const DICE_D4 = 4;
export const DICE_D6 = 6;
export const BASE_HEALTH = 6;
export const BASE_SPEED = 6;
export const BONUS_STAT_INCREASE = 2;
export const BONUS_HEALTH = BASE_HEALTH + BONUS_STAT_INCREASE;
export const BONUS_SPEED = BASE_SPEED + BONUS_STAT_INCREASE;
export const MAX_NAME_LENGTH = 32;
export const MIN_NAME_LENGTH = 2;

export enum BonusOption {
    Health = 'health',
    Speed = 'speed',
}

export enum DiceOption {
    D4 = 'd4',
    D6 = 'd6',
}

export enum DiceType {
    Attack = 'attackDice',
    Defense = 'defenseDice',
}
