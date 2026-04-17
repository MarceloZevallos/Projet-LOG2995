import { GameObjects, GridCoord, Sanctuary } from './game';
import { GameMode, PartyPlayer } from './party';

export type PlayerInput = Omit<PartyPlayer, 'spawn' | 'position'>;

export interface CreateSessionPayload {
    partyId: string;
    gameId: string;
    mode: GameMode;
    host: PlayerInput;
    spawnPoints: GridCoord[];
    sanctuaries: Sanctuary[];
    grid: number[][];
    virtualPlayers?: PlayerInput[];
    objects: GameObjects;
}

export interface JoinSessionPayload {
    partyId: string;
    player: PlayerInput;
}
