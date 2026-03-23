import { Injectable } from '@angular/core';
import { LOBBY_CHAT_STORAGE_KEY, LOBBY_EMIT_EVENTS, LOBBY_EVENTS, LOBBY_LOCAL_KEY } from '@app/constants/lobby.constants';
import { environment } from '@environments/environment';
import { Observable, Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';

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
}

export interface ChatMessage {
    userId: string;
    name: string;
    message: string;
    at: string;
    lobbyId?: string;
}

export interface KickNotification {
    reason: string;
}

export interface PlayerRemoved {
    userId: string;
    name: string;
    reason: string;
    by?: string;
}

export interface LobbyCancelled {
    lobbyId: string;
    reason?: string;
    message?: string;
}

export interface LobbyClosed {
    lobbyId: string;
}

export interface StartPayload {
    lobbyId: string;
}

export interface AckResponse {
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
    joinSocketId?: string;
}

@Injectable({ providedIn: 'root' })
export class LobbyClientService {
    private readonly chatStorageKey = LOBBY_CHAT_STORAGE_KEY;

    private socket: Socket | null = null;
    private lobbyState$ = new Subject<Lobby>();
    private chat$ = new Subject<ChatMessage>();
    private messagesStore = new Map<string, ChatMessage[]>();
    private currentLobby: Lobby | null = null;
    private kicked$ = new Subject<KickNotification>();
    private playerRemoved$ = new Subject<PlayerRemoved>();
    private lobbyCancelled$ = new Subject<LobbyCancelled>();
    private lobbyClosed$ = new Subject<LobbyClosed>();
    private start$ = new Subject<StartPayload>();

    constructor() {
        this.restoreMessagesStore();
    }

    connect(baseUrl = ''): void {
        if (this.socket) return;
        const url = baseUrl || environment.wsUrl;
        this.socket = io(`${url}/lobby`, {
            transports: ['websocket'],
        });

        this.socket.on(LOBBY_EVENTS.state, (data: Lobby) => {
            this.currentLobby = data;
            this.lobbyState$.next(data);
        });
        this.socket.on(LOBBY_EVENTS.chat, (message: ChatMessage) => {
            const key = message.lobbyId || LOBBY_LOCAL_KEY;
            const storedMessages = this.messagesStore.get(key) || [];
            storedMessages.push(message);
            storedMessages.sort((leftMessage, rightMessage) => new Date(leftMessage.at).getTime() - new Date(rightMessage.at).getTime());
            this.messagesStore.set(key, storedMessages);
            this.persistMessagesStore();
            this.chat$.next(message);
        });
        this.socket.on(LOBBY_EVENTS.kicked, (data: KickNotification) => this.kicked$.next(data));
        this.socket.on(LOBBY_EVENTS.playerRemoved, (data: PlayerRemoved) => this.playerRemoved$.next(data));
        this.socket.on(LOBBY_EVENTS.cancelled, (data: LobbyCancelled) => {
            if (data?.lobbyId) {
                this.messagesStore.delete(data.lobbyId);
                this.persistMessagesStore();
            }
            this.lobbyCancelled$.next(data);
        });
        this.socket.on(LOBBY_EVENTS.closed, (data: LobbyClosed) => {
            if (data?.lobbyId) {
                this.messagesStore.delete(data.lobbyId);
                this.persistMessagesStore();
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

    sendChat(lobbyId: string, userId: string, message: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.chat, { lobbyId, userId, message });
    }

    appendLocalMessage(lobbyId: string | undefined, message: ChatMessage): void {
        const key = lobbyId || LOBBY_LOCAL_KEY;
        const storedMessages = this.messagesStore.get(key) || [];
        storedMessages.push({ ...message, lobbyId: key });
        storedMessages.sort((leftMessage, rightMessage) => new Date(leftMessage.at).getTime() - new Date(rightMessage.at).getTime());
        this.messagesStore.set(key, storedMessages);
        this.persistMessagesStore();
        this.chat$.next({ ...message, lobbyId: key });
    }

    getStoredMessages(lobbyId?: string): ChatMessage[] {
        const key = lobbyId || LOBBY_LOCAL_KEY;
        return [...(this.messagesStore.get(key) || [])];
    }

    kickPlayer(lobbyId: string, targetUserId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.kick, { lobbyId, targetUserId });
    }

    lockLobby(lobbyId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.lock, { lobbyId });
    }

    unlockLobby(lobbyId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.unlock, { lobbyId });
    }

    startGame(lobbyId: string): void {
        this.socket?.emit(LOBBY_EMIT_EVENTS.start, { lobbyId });
    }

    addVirtualPlayer(lobbyId: string): Promise<AckResponse> {
        return new Promise((resolve) => {
            this.socket?.emit(LOBBY_EMIT_EVENTS.addVirtualPlayer, { lobbyId }, (response: AckResponse) => resolve(response));
        });
    }

    private persistMessagesStore(): void {
        try {
            sessionStorage.setItem(this.chatStorageKey, JSON.stringify(Object.fromEntries(this.messagesStore.entries())));
        } catch {
            //
        }
    }

    private restoreMessagesStore(): void {
        try {
            const raw = sessionStorage.getItem(this.chatStorageKey);
            if (!raw) return;

            const data = JSON.parse(raw) as Record<string, ChatMessage[]>;
            this.messagesStore = new Map(
                Object.entries(data).map(([key, messages]) => [
                    key,
                    (messages || []).sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()),
                ]),
            );
        } catch {
            this.messagesStore = new Map();
        }
    }
}
