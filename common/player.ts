import { GridCoord } from './game';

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
    team: number | null;
    active: boolean;
    hasFlag: boolean;
    spawn: GridCoord;
    abandoned?: boolean;
}
