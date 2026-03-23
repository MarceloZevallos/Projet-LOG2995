export type DiceOption = string;

export interface CharacterCombatStat {
    base: number;
    dice: DiceOption;
}

export interface Character {
    name: string;
    avatar: string;
    health: number;
    speed: number;
    attack: CharacterCombatStat;
    defense: CharacterCombatStat;
    _id?: number;
    deletedAt?: Date;
}
