import { inject, Injectable } from '@angular/core';
import {
    LOBBY_EMIT_EVENTS,
    LOBBY_EVENTS,
    LobbyRemovalReasonCode,
} from '@app/constants/lobby.constants';
import { GameMode } from '@common/party';
import { VirtualPlayerProfile } from '@common/player';
import { environment } from '@environments/environment';
import { Observable, Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { LobbyChatStoreService } from './lobby-chat-store.service';
import { ChatMessage, Lobby } from './lobby-client.types';

export interface KickNotification {
    reason: LobbyRemovalReasonCode;
}

interface PlayerRemoved {
    userId: string;
    name: string;
    reason: LobbyRemovalReasonCode;
    by?: string;
}

interface LobbyCancelled {
    lobbyId: string;
    reason?: string;
    message?: string;
}

interface LobbyClosed {
    lobbyId: string;
}

interface StartPayload {
    lobbyId: string;
}

interface AckResponse {
    status: 'ok' | 'error';
    message?: string;
    lobby?: Lobby;
}

interface CreateLobbyParams {
    lobbyId: string;
    userId: string;
    name: string;
    avatar?: string;
    maxPlayers?: number;
    gameId?: string;
    gameMode?: GameMode;
    joinSocketId?: string;
}

@Injectable({ providedIn: 'root' })
export class LobbyClientService {
    private readonly chatStore = inject(LobbyChatStoreService);

    private socket: Socket | null = null;
    private lobbyState$ = new Subject<Lobby>();
    private chat$ = new Subject<ChatMessage>();
    private currentLobby: Lobby | null = null;
    private kicked$ = new Subject<KickNotification>();
    private playerRemoved$ = new Subject<PlayerRemoved>();
    private lobbyCancelled$ = new Subject<LobbyCancelled>();
    private lobbyClosed$ = new Subject<LobbyClosed>();
    private start$ = new Subject<StartPayload>();

    connect(baseUrl = ''): void {
        if (this.socket) return;
        const url = baseUrl || environment.wsUrl;
        this.socket = this.createSocket(`${url}/lobby`);

        this.socket.on(LOBBY_EVENTS.state, (data: Lobby) => {
            this.currentLobby = data;
            this.lobbyState$.next(data);
        });
        this.socket.on(LOBBY_EVENTS.chat, (message: ChatMessage) => {
            const normalizedMessage = this.chatStore.appendMessage(message.lobbyId, message);
            this.chat$.next(normalizedMessage);
        });
        this.socket.on(LOBBY_EVENTS.kicked, (data: KickNotification) => this.kicked$.next(data));
        this.socket.on(LOBBY_EVENTS.playerRemoved, (data: PlayerRemoved) => this.playerRemoved$.next(data));
        this.socket.on(LOBBY_EVENTS.cancelled, (data: LobbyCancelled) => {
            if (data?.lobbyId) {
                this.chatStore.removeLobbyMessages(data.lobbyId);
            }
            this.lobbyCancelled$.next(data);
        });
        this.socket.on(LOBBY_EVENTS.closed, (data: LobbyClosed) => {
            if (data?.lobbyId) {
                this.chatStore.removeLobbyMessages(data.lobbyId);
            }
            this.lobbyClosed$.next(data);
        });
        this.socket.on(LOBBY_EVENTS.startGame, (data: StartPayload) => this.start$.next(data));
    }

    disconnect(): void {
        this.socket?.disconnect();
        this.socket = null;
        this.currentLobby = null;
    }

    onLobbyState(): Observable<Lobby> {
        return this.lobbyState$.asObservable();
    }
    onChat(): Observable<ChatMessage> {
        return this.chat$.asObservable();
    }

    onKicked(): Observable<KickNotification> {
        return this.kicked$.asObservable();
    }

    onPlayerRemoved(): Observable<PlayerRemoved> {
        return this.playerRemoved$.asObservable();
    }

    onLobbyCancelled(): Observable<LobbyCancelled> {
        return this.lobbyCancelled$.asObservable();
    }

    onLobbyClosed(): Observable<LobbyClosed> {
        return this.lobbyClosed$.asObservable();
    }

    onStart(): Observable<StartPayload> {
        return this.start$.asObservable();
    }

    isConnected(): boolean {
        return !!this.socket?.connected;
    }

    getCurrentLobby(): Lobby | null {
        if (!this.currentLobby) return null;
        return {
            ...this.currentLobby,
            players: [...this.currentLobby.players],
        };
    }

    createLobby(params: CreateLobbyParams): Promise<AckResponse> {
        return new Promise((resolve) => {
            this.socket?.emit(LOBBY_EMIT_EVENTS.create, params, (response: AckResponse) => resolve(response));
        });
    }

    joinLobby(lobbyId: string, userId: string, name: string, avatar?: string, joinSocketId?: string): Promise<AckResponse> {
        return new Promise((resolve) => {
            this.socket?.emit(LOBBY_EMIT_EVENTS.join, { lobbyId, userId, name, avatar, joinSocketId }, (response: AckResponse) => resolve(response));
        });
    }

    leaveLobby(lobbyId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.leave, { lobbyId });
    }

    lockLobby(lobbyId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.lock, { lobbyId });
    }

    unlockLobby(lobbyId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.unlock, { lobbyId });
    }

    sendChat(lobbyId: string, userId: string, message: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.chat, { lobbyId, userId, message });
    }

    appendLocalMessage(lobbyId: string | undefined, message: ChatMessage): void {
        const storedMessage = this.chatStore.appendMessage(lobbyId, message);
        this.chat$.next(storedMessage);
    }

    getStoredMessages(lobbyId?: string): ChatMessage[] {
        return this.chatStore.getStoredMessages(lobbyId);
    }

    kickPlayer(lobbyId: string, targetUserId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.kick, { lobbyId, targetUserId });
    }

    startGame(lobbyId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.start, { lobbyId });
    }

    addVirtualPlayer(lobbyId: string, profile: VirtualPlayerProfile): Promise<AckResponse> {
        return new Promise((resolve) => {
            this.socket?.emit(LOBBY_EMIT_EVENTS.addVirtualPlayer, { lobbyId, profile }, (response: AckResponse) => resolve(response));
        });
    }

    private createSocket(namespaceUrl: string): Socket {
        return io(namespaceUrl, {
            transports: ['polling'],
        });
    }
}
