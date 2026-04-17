import { GridCoord } from './game';
import type { TeamName } from './party';

export type VirtualPlayerProfile = 'aggressive' | 'defensive';
export type VirtualPlayerAttributeBonus = 'health' | 'speed';
export type VirtualPlayerCombatBonus = 'attack' | 'defense';

export interface VirtualPlayerBonuses {
    attribute: VirtualPlayerAttributeBonus;
    combat: VirtualPlayerCombatBonus;
}

export enum BuffType {
    Attack = 'attack',
    Health = 'health',
}

export interface BuffState {
    sanctuaryPos?: GridCoord;
    timeSinceBuffed?: number;
    isDouble?: boolean;
    gotBuff?: boolean;
}

export interface PlayerBuff {
    attack: BuffState;
    health: BuffState;
}

export interface PlayerStats {
    maxHealth: number;
    speed: number;
    attack: number;
    defense: number;
}

export interface PlayerDiceSet {
    attack: string;
    defense: string;
}

export interface Player {
    id: string;
    name: string;
    avatar: string;
    isOrganizer?: boolean;
    isVirtual?: boolean;
    virtualProfile?: VirtualPlayerProfile;
    virtualBonuses?: VirtualPlayerBonuses;
    stats: PlayerStats;
    dice: PlayerDiceSet;
    initialSpawn: GridCoord;
}

export interface PlayerState {
    position: GridCoord;
    health: number;
    movementLeft: number;
    actionLeft: number;
    victories: number;
    defeats?: number;
    totalHealthLost?: number;
    totalHealthDealt?: number;
    visitedTilesCount?: number;
    visitedTilesPercentage?: number;
    team: TeamName | null;
    active: boolean;
    carriedFlag: GridCoord | undefined;
    spawn: GridCoord;
    abandoned?: boolean;
    buff: PlayerBuff;
}
