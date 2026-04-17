import { Game } from './game';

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
    selectedAvatars: SelectedAvatar[]; 
    reservedAvatars: ReservedAvatar[]; 
    currentPlayers?: number;
    locked?: boolean;
    _id?: string;
    deletedAt?: Date;
}

export enum JoinableGameAvailabilityReasonCode {
    Closed = 'closed',
    Full = 'full',
    Locked = 'locked',
}

export type JoinableGameAvailabilityReason = `${JoinableGameAvailabilityReasonCode}`;

export interface JoinableGameAvailability {
    available: boolean;
    reason?: JoinableGameAvailabilityReason;
    joinableGame?: JoinableGame;
}
