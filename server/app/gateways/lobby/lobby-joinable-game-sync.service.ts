import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { getJoinableGameMaxPlayers } from '@common/joinable-game.utils';
import { formatError } from '@app/utils/utils';
import { Injectable, Logger } from '@nestjs/common';

const ROOM_PREFIX = 'room-';

@Injectable()
export class LobbyJoinableGameSyncService {
    constructor(
        private readonly joinableGameService: JoinableGameService,
        private readonly logger: Logger,
    ) {}

    isRoomBackedLobby(lobbyId: string): boolean {
        return !!this.extractJoinableGameId(lobbyId);
    }

    async resolveLobbyMaxPlayers(lobbyId: string, fallbackMaxPlayers: number): Promise<number> {
        const joinableGameId = this.extractJoinableGameId(lobbyId);
        if (!joinableGameId) {
            return fallbackMaxPlayers;
        }

        try {
            const joinableGame = await this.joinableGameService.getJoinableGame(joinableGameId);
            return getJoinableGameMaxPlayers(joinableGame);
        } catch (error: unknown) {
            this.logger.warn(
                `Echec de resolution du nombre maximum de joueurs pour la salle "${lobbyId}" `
                + `via la partie joignable : ${formatError(error)}`,
            );
            return fallbackMaxPlayers;
        }
    }

    async rebindJoinableGameSocket(lobbyId: string, previousSocketId: string | undefined, nextSocketId: string): Promise<boolean> {
        const joinableGameId = this.extractJoinableGameId(lobbyId);
        if (!joinableGameId || !previousSocketId || previousSocketId === nextSocketId) {
            return false;
        }

        await this.joinableGameService.transferSocketSelections(joinableGameId, previousSocketId, nextSocketId);
        return true;
    }

    async deleteJoinableGameByRoomId(roomId: string): Promise<boolean> {
        if (!this.isRoomBackedLobby(roomId)) {
            return false;
        }

        try {
            await this.joinableGameService.deleteJoinableGameByRoomId(roomId);
            return true;
        } catch (error: unknown) {
            this.logger.warn(
                `Echec de suppression de la partie joignable pour la salle "${roomId}" `
                + `pendant le nettoyage du lobby : ${formatError(error)}`,
            );
            return false;
        }
    }

    async leaveJoinableGameForLobby(lobbyId: string, socketId: string): Promise<boolean> {
        const joinableGameId = this.extractJoinableGameId(lobbyId);
        if (!joinableGameId) {
            return false;
        }

        try {
            await this.joinableGameService.leaveJoinableGame(joinableGameId, socketId);
            return true;
        } catch (error: unknown) {
            this.logger.warn(
                `Echec du retrait du socket "${socketId}" de la partie joignable "${joinableGameId}" `
                + `pendant le nettoyage du lobby : ${formatError(error)}`,
            );
            return false;
        }
    }

    private extractJoinableGameId(lobbyId: string): string | null {
        if (!lobbyId.startsWith(ROOM_PREFIX)) {
            return null;
        }
        return lobbyId.slice(ROOM_PREFIX.length);
    }
}

