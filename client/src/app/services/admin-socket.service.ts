import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';

@Injectable({
    providedIn: 'root',
})
export class AdminSocketService {
    private readonly socket: Socket;

    constructor() {
        this.socket = io('http://localhost:3000', {
            transports: ['websocket'],
        });
    }

    onGamesUpdated(): Observable<void> {
        return new Observable((observer) => {
            this.socket.on('gamesUpdated', () => {
                observer.next();
            });

            return () => {
                this.socket.off('gamesUpdated');
            };
        });
    }

    disconnect(): void {
        if (this.socket) {
            this.socket.disconnect();
        }
    }
}
