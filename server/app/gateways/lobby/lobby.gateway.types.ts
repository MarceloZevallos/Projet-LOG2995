import { LobbyPlayer } from '@app/services/lobby/lobby.types';
import { GameMode } from '@common/party';
import { VirtualPlayerProfile } from '@common/player';

export interface JoinPayload {
    lobbyId: string;
    userId: string;
    name: string;
    avatar?: string;
    maxPlayers?: number;
    gameId?: string;
    gameMode?: GameMode;
    joinSocketId?: string;
}

export interface ChatPayload {
    lobbyId: string;
    userId: string;
    message: string;
}

export interface LobbyIdPayload {
    lobbyId: string;
}

export interface AddVirtualPlayerPayload extends LobbyIdPayload {
    profile?: VirtualPlayerProfile;
}

export interface KickPayload extends LobbyIdPayload {
    targetUserId: string;
}

export interface LobbyPlayersContainer {
    players: LobbyPlayer[];
}

export function normalizeVirtualPlayerProfile(profile: VirtualPlayerProfile | undefined): VirtualPlayerProfile {
    return profile === 'defensive' ? 'defensive' : 'aggressive';
}
