import { Injectable } from '@angular/core';
import { JoinableGame, JoinableGameAvatarState } from '@common/joinable-game';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';

@Injectable({
    providedIn: 'root',
})
export class JoinSocketService {
    private socket: Socket;

    constructor() {
        this.socket = this.createSocket();
    }

    protected createSocket(): Socket {
        return io(environment.wsUrl, {
            transports: ['websocket'],
        });
    }

    onJoinableGamesUpdated(): Observable<void> {
        return new Observable((observer) => {
            this.socket.on('joinableGamesUpdated', () => {
                observer.next();
            });

            return () => {
                this.socket.off('joinableGamesUpdated');
            };
        });
    }

    onAvatarsUpdated(): Observable<JoinableGameAvatarState> {
        return new Observable((observer) => {
            this.socket.on('reservedAvatarsUpdated', (avatarState) => {
                observer.next(avatarState);
            });

            return () => {
                this.socket.off('reservedAvatarsUpdated');
            };
        });
    }

    getSocketId(): string | undefined {
        return this.socket?.id;
    }

    disconnect(): void {
        if (this.socket) {
            this.socket.emit('disconnectPlayer');
            this.socket.disconnect();
        }
    }

    cleanupSelections(): void {
        if (this.socket) {
            this.socket.emit('disconnectPlayer');
        }
    }

    joinRoom(joinableGame: JoinableGame): void {
        this.socket.emit('joinRoom', joinableGame.roomId);
    }

    joinCharacterCreation(joinableGame: JoinableGame): void {
        this.socket.emit('joinCharacterCreation', {
            joinableGameId: joinableGame._id,
        });
    }

    updateSelectedAvatars(joinableGameId: string, selectedAvatar: string): void {
        this.socket.emit('avatarReservationRequest', {
            joinableGameId,
            selectedAvatar,
        });
    }
}
