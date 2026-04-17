import { Injectable } from '@angular/core';
import { AdminEvents } from '@common/admin-events';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';

@Injectable({
    providedIn: 'root',
})
export class AdminSocketService {
    private socket: Socket | null = this.createSocket();

    protected createSocket(): Socket {
        return io(environment.wsUrl, {
            transports: ['polling'],
        });
    }

    onGamesUpdated(): Observable<void> {
        return new Observable((observer) => {
            const socket = this.getSocket();
            socket.on(AdminEvents.GamesUpdated, () => {
                observer.next();
            });

            return () => {
                socket.off(AdminEvents.GamesUpdated);
            };
        });
    }

    disconnect(): void {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
    }

    private getSocket(): Socket {
        if (!this.socket) {
            this.socket = this.createSocket();
        }

        return this.socket;
    }
}
