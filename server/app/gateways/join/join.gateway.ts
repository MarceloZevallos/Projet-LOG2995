import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { JoinableGameAvatarState } from '@common/joinable-game';
import { Injectable, Logger } from '@nestjs/common';
import { OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JoinEvents } from './join.gateway.events';

interface AvatarReservationPayload {
    joinableGameId: string;
    selectedAvatar: string;
}

interface JoinCharacterCreationPayload {
    joinableGameId: string;
}

@WebSocketGateway({ cors: true })
@Injectable()
export class JoinGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer() private readonly server: Server;

    constructor(private readonly logger: Logger, private readonly joinableGameService: JoinableGameService) {}

    handleConnection(socket: Socket) {
        this.logger.log(`Join connexion par l'utilisateur avec id : ${socket.id}`);
    }

    handleDisconnect(socket: Socket) {
        this.logger.log(`Join déconnexion par l'utilisateur avec id : ${socket.id}`);
        void this.cleanupSocketSelections(socket.id);
        this.notifyJoinableGamesUpdated();
    }

    notifyJoinableGamesUpdated() {
        this.server.emit(JoinEvents.JoinableGamesUpdated);
    }

    @SubscribeMessage(JoinEvents.JoinRoom)
    joinRoom(socket: Socket, roomId: string) {
        socket.join(roomId);
    }

    @SubscribeMessage(JoinEvents.Disconnect)
    disconnectPlayer(socket: Socket) {
        void this.cleanupSocketSelections(socket.id);
    }

    @SubscribeMessage(JoinEvents.JoinCharacterCreation)
    async joinCharacterCreation(socket: Socket, payload: JoinCharacterCreationPayload) {
        const joinableGame = await this.joinableGameService.joinCharacterCreation(payload.joinableGameId, socket.id);
        const roomId = `characters-${joinableGame.roomId}`;

        socket.join(roomId);
        this.server.to(roomId).emit(JoinEvents.ReservedAvatarsUpdated, this.createAvatarState(joinableGame));
        this.notifyJoinableGamesUpdated();
    }

    @SubscribeMessage(JoinEvents.AvatarReservationRequest)
    async updateReservedAvatars(socket: Socket, payload: AvatarReservationPayload) {
        const joinableGame = await this.joinableGameService.reserveAvatar(payload.joinableGameId, socket.id, payload.selectedAvatar);
        this.server.to(`characters-${joinableGame.roomId}`).emit(JoinEvents.ReservedAvatarsUpdated, this.createAvatarState(joinableGame));
    }

    notifyJoinableGameFull(joinableGameId?: string) {
        this.server.emit(JoinEvents.JoinableGameFull, joinableGameId);
    }

    notifyReservedAvatarsUpdated(roomId: string, avatarState: JoinableGameAvatarState) {
        this.server.to(`characters-${roomId}`).emit(JoinEvents.ReservedAvatarsUpdated, avatarState);
    }

    private async cleanupSocketSelections(socketId: string): Promise<void> {
        const updatedGames = await this.joinableGameService.removeSocketSelections(socketId);
        if (!updatedGames.length) return;

        for (const game of updatedGames) {
            this.notifyReservedAvatarsUpdated(game.roomId, this.createAvatarState(game));
        }
        this.notifyJoinableGamesUpdated();
    }

    private createAvatarState(joinableGame: JoinableGameAvatarState): JoinableGameAvatarState {
        return {
            selectedAvatars: joinableGame.selectedAvatars ?? [],
            reservedAvatars: joinableGame.reservedAvatars ?? [],
        };
    }
}
