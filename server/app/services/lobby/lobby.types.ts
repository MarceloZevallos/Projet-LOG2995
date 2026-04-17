import { GameMode } from '@common/party';
import { VirtualPlayerBonuses, VirtualPlayerProfile } from '@common/player';

export interface LobbyPlayer {
    socketId: string;
    userId: string;
    name: string;
    avatar?: string;
    isOrganizer?: boolean;
    virtualProfile?: VirtualPlayerProfile;
    virtualBonuses?: VirtualPlayerBonuses;
}

export interface Lobby {
    id: string;
    gameId?: string;
    gameMode: GameMode;
    players: LobbyPlayer[];
    locked: boolean;
    maxPlayers: number;
    createdAt: Date;
}
