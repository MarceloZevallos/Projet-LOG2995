export type CharacterAnimationKey = 'attack' | 'hurt' | 'idle' | 'ko' | 'victory';
export type CharacterAnimationRenderSide = 'left' | 'right';

export interface CharacterAnimationSet {
    attack: string;
    hurt: string;
    idle: string;
    ko: string;
    victory: string;
}
