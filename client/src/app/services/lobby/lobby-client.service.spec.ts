import { TestBed } from '@angular/core/testing';
import { LOBBY_EMIT_EVENTS, LOBBY_EVENTS } from '@app/constants/lobby.constants';
import { GameMode } from '@common/party';
import { Socket } from 'socket.io-client';
import { LobbyChatStoreService } from './lobby-chat-store.service';
import { ChatMessage, Lobby } from './lobby-client.types';
import { LobbyClientService } from './lobby-client.service';

interface LobbyAckResponse {
    status: 'ok' | 'error';
    message?: string;
}

type SocketHandler = (payload: unknown) => void;

class FakeSocket {
    connected = true;
    nextAck: LobbyAckResponse = { status: 'ok' };

    private handlers = new Map<string, SocketHandler[]>();

    emit = jasmine.createSpy('emit').and.callFake(
        (_event: string, _payload?: unknown, ack?: (response: LobbyAckResponse) => void) => {
            if (typeof ack === 'function') {
                ack(this.nextAck);
            }
        },
    );

    disconnect = jasmine.createSpy('disconnect').and.callFake(() => {
        this.connected = false;
    });

    on(event: string, handler: SocketHandler): this {
        const handlers = this.handlers.get(event) ?? [];
        handlers.push(handler);
        this.handlers.set(event, handlers);
        return this;
    }

    off(event: string): this {
        this.handlers.delete(event);
        return this;
    }

    trigger(event: string, payload: unknown): void {
        const handlers = this.handlers.get(event) ?? [];
        for (const handler of handlers) {
            handler(payload);
        }
    }
}

describe('LobbyClientService', () => {
    let service: LobbyClientService;
    let fakeSocket: FakeSocket;
    let ioSpy: jasmine.Spy;

    beforeEach(() => {
        sessionStorage.clear();
        fakeSocket = new FakeSocket();

        TestBed.configureTestingModule({
            providers: [LobbyClientService, LobbyChatStoreService],
        });
        service = TestBed.inject(LobbyClientService);
        ioSpy = spyOn(service as unknown as { createSocket: (namespaceUrl: string) => Socket }, 'createSocket').and.returnValue(
            fakeSocket as unknown as Socket,
        );
    });

    it('connect should create a lobby namespace socket once and forward lobby state events', () => {
        const receivedStates: Lobby[] = [];
        service.onLobbyState().subscribe((state) => receivedStates.push(state));

        service.connect('http://ws.example');
        service.connect('http://ws.example');

        const lobby: Lobby = {
            gameId: 'game-1',
            gameMode: GameMode.Ctf,
            id: 'lobby-1',
            locked: false,
            maxPlayers: 4,
            players: [{ name: 'Alice', socketId: 's-1', userId: 'u-1' }],
        };
        fakeSocket.trigger(LOBBY_EVENTS.state, lobby);

        expect(ioSpy).toHaveBeenCalledTimes(1);
        expect(ioSpy).toHaveBeenCalledWith('http://ws.example/lobby');
        expect(receivedStates).toEqual([lobby]);

        const currentLobby = service.getCurrentLobby();
        expect(currentLobby).toEqual(lobby);
        currentLobby?.players.push({ name: 'Bob', socketId: 's-2', userId: 'u-2' });
        expect(service.getCurrentLobby()?.players.length).toBe(1);
    });

    it('chat events should be stored and emitted through onChat', () => {
        const receivedMessages: ChatMessage[] = [];
        service.onChat().subscribe((message) => receivedMessages.push(message));
        service.connect('http://ws.example');

        fakeSocket.trigger(LOBBY_EVENTS.chat, {
            at: '2026-01-01T10:00:00.000Z',
            lobbyId: 'lobby-1',
            message: 'Salut',
            name: 'Alice',
            userId: 'u-1',
        } satisfies ChatMessage);

        expect(receivedMessages.length).toBe(1);
        expect(receivedMessages[0].lobbyId).toBe('lobby-1');
        expect(service.getStoredMessages('lobby-1').length).toBe(1);
    });

    it('createLobby should resolve with the server ack payload', async () => {
        service.connect('http://ws.example');
        fakeSocket.nextAck = { message: 'Lobby exists', status: 'error' };

        const response = await service.createLobby({
            gameId: 'game-1',
            gameMode: GameMode.Classic,
            lobbyId: 'lobby-1',
            maxPlayers: 4,
            name: 'Alice',
            userId: 'u-1',
        });

        expect(fakeSocket.emit).toHaveBeenCalledWith(
            LOBBY_EMIT_EVENTS.create,
            jasmine.objectContaining({ lobbyId: 'lobby-1', userId: 'u-1' }),
            jasmine.any(Function),
        );
        expect(response).toEqual({ message: 'Lobby exists', status: 'error' });
    });

    it('cancelled and closed events should clear stored messages for the affected lobby', () => {
        service.connect('http://ws.example');
        service.appendLocalMessage('lobby-1', {
            at: '2026-01-01T10:00:00.000Z',
            message: 'Message local',
            name: 'System',
            userId: 'system',
        });
        expect(service.getStoredMessages('lobby-1').length).toBe(1);

        fakeSocket.trigger(LOBBY_EVENTS.cancelled, { lobbyId: 'lobby-1' });
        expect(service.getStoredMessages('lobby-1')).toEqual([]);

        service.appendLocalMessage('lobby-1', {
            at: '2026-01-01T10:00:01.000Z',
            message: 'Message local 2',
            name: 'System',
            userId: 'system',
        });
        fakeSocket.trigger(LOBBY_EVENTS.closed, { lobbyId: 'lobby-1' });
        expect(service.getStoredMessages('lobby-1')).toEqual([]);
    });

    it('disconnect should close socket and reset current state', () => {
        service.connect('http://ws.example');
        fakeSocket.trigger(LOBBY_EVENTS.state, {
            id: 'lobby-1',
            locked: false,
            maxPlayers: 2,
            players: [{ name: 'Alice', socketId: 's-1', userId: 'u-1' }],
        } satisfies Lobby);

        expect(service.getCurrentLobby()).not.toBeNull();
        service.disconnect();

        expect(fakeSocket.disconnect).toHaveBeenCalled();
        expect(service.isConnected()).toBeFalse();
        expect(service.getCurrentLobby()).toBeNull();
    });
});
