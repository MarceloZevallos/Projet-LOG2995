export const LOBBY_EVENTS = {
    state: 'lobby_state',
    chat: 'chat_message',
    playerAdded: 'player_added',
    kicked: 'kicked',
    playerRemoved: 'player_removed',
    cancelled: 'lobby_cancelled',
    closed: 'lobby_closed',
    startGame: 'start_game',
} as const;

export const LOBBY_EMIT_EVENTS = {
    create: 'create_lobby',
    join: 'join_lobby',
    leave: 'leave_lobby',
    chat: 'chat_message',
    kick: 'kick_player',
    lock: 'lock_lobby',
    unlock: 'unlock_lobby',
    start: 'start_game',
    addVirtualPlayer: 'add_virtual_player',
} as const;

export const LOBBY_LOCAL_KEY = '__local';
export const LOBBY_CHAT_STORAGE_KEY = 'waiting.chat.messages';
export const MIN_PLAYERS_STARTING = 2;

export const LOBBY_REASONS = {
    kickedByOrganizer: 'kicked_by_organizer',
    disconnected: 'disconnected',
    left: 'left',
} as const;

export enum LobbyRemovalReason {
    KickedByOrganizer = 'kicked_by_organizer',
    Disconnected = 'disconnected',
    Left = 'left',
}

export type LobbyRemovalReasonCode = `${LobbyRemovalReason}`;

export const SYSTEM_SENDER = {
    id: 'system',
    name: 'System',
} as const;
