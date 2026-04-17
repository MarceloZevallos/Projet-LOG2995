export const LOBBY_ERRORS = {
    notFound: 'Salle introuvable.',
    locked: 'Salle verrouillee.',
    joinFailed: 'Impossible de rejoindre la salle (pleine ou verrouillee).',
    notMember: 'Vous ne faites pas partie de cette salle.',
    notOrganizer: "Vous n'etes pas l'organisateur de cette salle.",
    playerNotFound: 'Joueur introuvable.',
    notEnoughPlayers: 'Pas assez de joueurs.',
    virtualPlayerFailed: "Impossible d'ajouter un joueur virtuel.",
} as const;

export const DEFAULT_MAX_PLAYERS = 4;
export const MAX_ACTIVE_LOBBIES = 15;
export const MIN_PLAYERS_TO_START = 2;
export const VIRTUAL_PLAYER_PREFIX = 'jv';
export const VIRTUAL_PLAYER_NAME_PREFIX = 'JV';
export const ID_RADIX = 36;
export const RANDOM_ID_SLICE_START = 2;
export const RANDOM_ID_SLICE_END = 7;
export const VIRTUAL_PLAYER_AVATARS = [
    'assets/avatars/Zeus.png',
    'assets/avatars/Hera.png',
    'assets/avatars/Poseidon.png',
    'assets/avatars/Athena.png',
    'assets/avatars/Apollo.png',
    'assets/avatars/Artemis.png',
    'assets/avatars/Ares.png',
    'assets/avatars/Aphrodite.png',
    'assets/avatars/Hermes.png',
    'assets/avatars/Dionysus.png',
    'assets/avatars/Hephaestus.png',
    'assets/avatars/Demeter.png',
] as const;

export const VIRTUAL_PLAYER_NAMES = [
    'Ajax',
    'Argos',
    'Briaree',
    'Cadmos',
    'Castor',
    'Drakon',
    'Erebe',
    'Helios',
    'Icare',
    'Lynx',
    'Nestor',
    'Orion',
] as const;

export const LOBBY_EVENTS = {
    state: 'lobby_state',
    closed: 'lobby_closed',
    cancelled: 'lobby_cancelled',
    chat: 'chat_message',
    playerAdded: 'player_added',
    playerRemoved: 'player_removed',
    kicked: 'kicked',
    startGame: 'start_game',
} as const;

export const LOBBY_REASONS = {
    organizerDisconnected: 'organizer_disconnected',
    kickedByOrganizer: 'kicked_by_organizer',
    disconnected: 'disconnected',
    left: 'left',
} as const;

export const SYSTEM_SENDER_ID = 'system';
export const SYSTEM_SENDER_NAME = 'System';
