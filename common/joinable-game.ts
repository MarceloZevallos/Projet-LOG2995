import { Game } from './game';
import { SPAWN_LIMITS_BY_GRID_SIZE } from './spawn-limits';

export interface ReservedAvatar {
    avatar: string;
    socketId: string;
}

export interface SelectedAvatar {
    avatar: string;
    socketId: string;
}

export interface JoinableGameAvatarState {
    selectedAvatars: SelectedAvatar[];
    reservedAvatars: ReservedAvatar[];
}

export interface JoinableGame {
    game: Game;
    playerSocketIds: string[];
    characterCreationSocketIds: string[];
    roomId: string;
    selectedAvatars: SelectedAvatar[]; // Avatars taken by player that joined
    reservedAvatars: ReservedAvatar[]; // Avatars reserved by a player in character creation, didnt join yet
    currentPlayers?: number;
    locked?: boolean;
    _id?: string;
    deletedAt?: Date;
}

export type JoinableGameAvailabilityReason = 'closed' | 'full' | 'locked';

export interface JoinableGameAvailability {
    available: boolean;
    reason?: JoinableGameAvailabilityReason;
    joinableGame?: JoinableGame;
}

export function getJoinableGameMaxPlayers(joinableGame: JoinableGame): number {
    return SPAWN_LIMITS_BY_GRID_SIZE[joinableGame.game.size]?.max ?? joinableGame.game.size;
}

export function getJoinableGamePlayerCount(joinableGame: JoinableGame): number {
    return joinableGame.currentPlayers ?? joinableGame.playerSocketIds?.length ?? 0;
}

export function isJoinableGameFull(joinableGame: JoinableGame): boolean {
    const playerCount = getJoinableGamePlayerCount(joinableGame);
    return playerCount >= getJoinableGameMaxPlayers(joinableGame);
}
