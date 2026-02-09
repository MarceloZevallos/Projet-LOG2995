const RANDOM_THRESHOLD = 0.5;
const BASE_ATTACK = 4;
const BASE_DEFENSE = 4;
const DICE_D4 = 4;
const DICE_D6 = 6;
const BASE_HEALTH = 6;
const BASE_SPEED = 6;
const BONUS_STAT_INCREASE = 2;
const BONUS_HEALTH = BASE_HEALTH + BONUS_STAT_INCREASE;
const BONUS_SPEED = BASE_SPEED + BONUS_STAT_INCREASE;
const MAX_NAME_LENGTH = 32;

enum BonusOption {
    HEALTH = 'health',
    SPEED = 'speed',
}

enum DiceOption {
    D4 = 'd4',
    D6 = 'd6',
}

export enum DiceType {
    ATTACK = 'attackDice',
    DEFENSE = 'defenseDice',
}

export const Constants = {
    RANDOM_THRESHOLD,
    BASE_ATTACK,
    BASE_DEFENSE,
    DICE_D4,
    DICE_D6,
    BASE_HEALTH,
    BASE_SPEED,
    BONUS_STAT_INCREASE,
    BONUS_HEALTH,
    BONUS_SPEED,
    MAX_NAME_LENGTH,
    BonusOption,
    DiceOption,
    DiceType,
};
