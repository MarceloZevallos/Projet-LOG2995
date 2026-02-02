type DiceOption = string;

export interface Character {
    name: string;
    avatar: string;
    health: number;
    speed: number;
    attack: {
        base: number;
        dice: DiceOption;
    };
    defense: {
        base: number;
        dice: DiceOption;
    };
}