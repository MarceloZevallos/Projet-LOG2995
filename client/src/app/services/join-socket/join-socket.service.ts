import { Injectable } from '@angular/core';
import { JoinableGame, JoinableGameAvatarState } from '@common/joinable-game';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';

@Injectable({
    providedIn: 'root',
})
export class JoinSocketService {
    private socket: Socket | null = this.createSocket();

    protected createSocket(): Socket {
        return io(environment.wsUrl, {
            transports: ['polling'],
        });
    }

    onJoinableGamesUpdated(): Observable<void> {
        return new Observable((observer) => {
            const socket = this.getSocket();
            socket.on('joinableGamesUpdated', () => {
                observer.next();
            });

            return () => {
                socket.off('joinableGamesUpdated');
            };
        });
    }

    onAvatarsUpdated(): Observable<JoinableGameAvatarState> {
        return new Observable((observer) => {
            const socket = this.getSocket();
            socket.on('reservedAvatarsUpdated', (avatarState) => {
                observer.next(avatarState);
            });

            return () => {
                socket.off('reservedAvatarsUpdated');
            };
        });
    }

    getSocketId(): string | undefined {
        return this.getSocket().id;
    }

    disconnect(): void {
        if (this.socket) {
            this.socket.emit('disconnectPlayer');
            this.socket.disconnect();
            this.socket = null;
        }
    }

    cleanupSelections(): void {
        if (this.socket) {
            this.socket.emit('disconnectPlayer');
        }
    }

    joinRoom(joinableGame: JoinableGame): void {
        this.getSocket().emit('joinRoom', joinableGame.roomId);
    }

    joinCharacterCreation(joinableGame: JoinableGame): void {
        this.getSocket().emit('joinCharacterCreation', {
            joinableGameId: joinableGame._id,
        });
    }

    updateSelectedAvatars(joinableGameId: string, selectedAvatar: string): void {
        this.getSocket().emit('avatarReservationRequest', {
            joinableGameId,
            selectedAvatar,
        });
    }

    private getSocket(): Socket {
        if (!this.socket) {
            this.socket = this.createSocket();
        }

        return this.socket;
    }
}
