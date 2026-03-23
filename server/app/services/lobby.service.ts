import {
    DEFAULT_MAX_PLAYERS,
    ID_RADIX,
    MAX_ACTIVE_LOBBIES,
    MIN_PLAYERS_TO_START,
    RANDOM_ID_SLICE_END,
    RANDOM_ID_SLICE_START,
    VIRTUAL_PLAYER_AVATARS,
    VIRTUAL_PLAYER_NAME_PREFIX,
    VIRTUAL_PLAYER_PREFIX,
} from '@app/constants/lobby.constants';
import { Injectable, Logger } from '@nestjs/common';

const USER_ID_SUFFIX_LENGTH = 4;

export interface LobbyPlayer {
    socketId: string;
    userId: string;
    name: string;
    avatar?: string;
    isOrganizer?: boolean;
}

export interface Lobby {
    id: string;
    gameId?: string;
    players: LobbyPlayer[];
    locked: boolean;
    maxPlayers: number;
    createdAt: Date;
}

@Injectable()
export class LobbyService {
    private readonly logger = new Logger(LobbyService.name);
    private readonly lobbies = new Map<string, Lobby>();

    private resolveUniqueName(lobby: Lobby, desiredName: string, userId: string): string {
        const trimmedName = desiredName.trim();
        const baseName = trimmedName || `Joueur-${userId.slice(-USER_ID_SUFFIX_LENGTH)}`;
        const takenNames = new Set(
            lobby.players
                .filter((player) => player.userId !== userId)
                .map((player) => player.name),
        );

        if (!takenNames.has(baseName)) {
            return baseName;
        }

        let suffix = 2;
        let candidate = `${baseName}-${suffix}`;
        while (takenNames.has(candidate)) {
            suffix++;
            candidate = `${baseName}-${suffix}`;
        }

        return candidate;
    }

    hasLobby(id: string): boolean {
        return this.lobbies.has(id);
    }

    canCreateLobby(): boolean {
        return this.lobbies.size < MAX_ACTIVE_LOBBIES;
    }

    allocateLobbyId(preferredId?: string): string | null {
        if (preferredId && this.isLobbyIdAvailable(preferredId)) {
            return preferredId;
        }

        for (let id = 1; id <= MAX_ACTIVE_LOBBIES; id++) {
            const lobbyId = String(id);
            if (!this.hasLobby(id.toString())) {
                return lobbyId;
            }
        }
        return null;
    }

    private isValidLobbyId(id: string): boolean {
        if (!id) return false;
        return /^room-[A-Za-z0-9_-]+$/.test(id);
    }

    private isLobbyIdAvailable(id: string): boolean {
        return this.isValidLobbyId(id) && !this.hasLobby(id);
    }

    private refreshLockState(lobby: Lobby): void {
        lobby.locked = lobby.players.length >= lobby.maxPlayers;
    }

    private deleteLobbyIfEmpty(id: string, lobby: Lobby): boolean {
        if (lobby.players.length !== 0) return false;
        this.lobbies.delete(id);
        this.logger.log(`Deleted empty lobby ${id}`);
        return true;
    }

    createLobby(id: string, organizer: LobbyPlayer, maxPlayers = DEFAULT_MAX_PLAYERS, gameId?: string): Lobby {
        const lobby: Lobby = {
            id,
            gameId,
            players: [{ ...organizer, isOrganizer: true }],
            locked: false,
            maxPlayers,
            createdAt: new Date(),
        };
        this.lobbies.set(id, lobby);
        this.logger.log(`Created lobby ${id}`);
        return lobby;
    }

    getLobby(id: string): Lobby | undefined {
        return this.lobbies.get(id);
    }

    joinLobby(id: string, player: LobbyPlayer): Lobby | null {
        const lobby = this.lobbies.get(id);
        if (!lobby) return null;
        const existingPlayer = lobby.players.find((currentPlayer) => currentPlayer.userId === player.userId);
        if (existingPlayer) {
            existingPlayer.socketId = player.socketId;
            existingPlayer.avatar = player.avatar;
            return lobby;
        }
        if (lobby.locked) return null;
        if (lobby.players.length >= lobby.maxPlayers) return null;
        lobby.players.push({
            ...player,
            name: this.resolveUniqueName(lobby, player.name, player.userId),
        });
        this.refreshLockState(lobby);
        return lobby;
    }

    addVirtualPlayer(id: string): Lobby | null {
        const lobby = this.lobbies.get(id);
        if (!lobby) return null;
        if (lobby.locked) return null;
        if (lobby.players.length >= lobby.maxPlayers) return null;

        const virtualNumber =
            lobby.players
                .filter((player) => player.userId.startsWith(`${VIRTUAL_PLAYER_PREFIX}-`))
                .reduce((max, player) => {
                    const number = parseInt(player.name.replace(`${VIRTUAL_PLAYER_NAME_PREFIX}-`, ''), 10);
                    return isNaN(number) ? max : Math.max(max, number);
                }, 0) + 1;
        const randomSuffix = Math.random().toString(ID_RADIX).slice(RANDOM_ID_SLICE_START, RANDOM_ID_SLICE_END);
        const uniqueId = `${VIRTUAL_PLAYER_PREFIX}-${Date.now()}-${randomSuffix}`;
        const virtualPlayer: LobbyPlayer = {
            socketId: `virtual-${uniqueId}`,
            userId: uniqueId,
            name: `${VIRTUAL_PLAYER_NAME_PREFIX}-${virtualNumber}`,
            avatar: this.getRandomVirtualAvatar(),
        };

        lobby.players.push(virtualPlayer);
        this.refreshLockState(lobby);
        return lobby;
    }

    private getRandomVirtualAvatar(): string {
        const randomIndex = Math.floor(Math.random() * VIRTUAL_PLAYER_AVATARS.length);
        return VIRTUAL_PLAYER_AVATARS[randomIndex];
    }

    leaveLobby(id: string, socketId: string): Lobby | null {
        const lobby = this.lobbies.get(id);
        if (!lobby) return null;
        const index = lobby.players.findIndex((player) => player.socketId === socketId);
        if (index === -1) return lobby;
        const [removed] = lobby.players.splice(index, 1);

        if (removed.isOrganizer && lobby.players.length > 0) {
            lobby.players[0].isOrganizer = true;
        }

        if (this.deleteLobbyIfEmpty(id, lobby)) return null;

        this.refreshLockState(lobby);

        return lobby;
    }

    kickPlayer(id: string, userId: string): Lobby | null {
        const lobby = this.lobbies.get(id);
        if (!lobby) return null;
        const index = lobby.players.findIndex((player) => player.userId === userId);
        if (index === -1) return lobby;
        lobby.players.splice(index, 1);
        if (this.deleteLobbyIfEmpty(id, lobby)) return null;
        this.refreshLockState(lobby);
        return lobby;
    }

    lockLobby(id: string): Lobby | null {
        const lobby = this.lobbies.get(id);
        if (!lobby) return null;
        lobby.locked = true;
        return lobby;
    }

    unlockLobby(id: string): Lobby | null {
        const lobby = this.lobbies.get(id);
        if (!lobby) return null;
        lobby.locked = lobby.players.length >= lobby.maxPlayers;
        return lobby;
    }

    canStart(id: string): boolean {
        const lobby = this.lobbies.get(id);
        if (!lobby) return false;
        return lobby.players.length >= MIN_PLAYERS_TO_START;
    }

    closeLobby(id: string): boolean {
        if (!this.lobbies.has(id)) return false;
        this.lobbies.delete(id);
        this.logger.log(`Closed lobby ${id}`);
        return true;
    }

    entries(): IterableIterator<[string, Lobby]> {
        return this.lobbies.entries();
    }
}
