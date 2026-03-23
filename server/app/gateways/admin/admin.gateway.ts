import { Injectable, Logger } from '@nestjs/common';
import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AdminEvents } from './admin.gateway.events';

@WebSocketGateway({ cors: true })
@Injectable()
export class AdminGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer() private readonly server: Server;

    constructor(private readonly logger: Logger) {}

    handleConnection(socket: Socket) {
        this.logger.log(`Admin connexion par l'utilisateur avec id : ${socket.id}`);
    }

    handleDisconnect(socket: Socket) {
        this.logger.log(`Admin deconnexion par l'utilisateur avec id : ${socket.id}`);
    }

    notifyGamesUpdated() {
        this.server.emit(AdminEvents.GamesUpdated);
    }
}
