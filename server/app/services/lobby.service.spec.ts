import { LobbyService } from './lobby.service';

describe('LobbyService', () => {
    let service: LobbyService;

    beforeEach(() => {
        service = new LobbyService();
    });

    it('should keep the existing player name instead of duplicating them on rejoin', () => {
        service.createLobby('lobby-1', {
            socketId: 'socket-1',
            userId: 'user-1',
            name: 'Alice',
        });

        const updatedLobby = service.joinLobby('lobby-1', {
            socketId: 'socket-2',
            userId: 'user-1',
            name: 'Alice Prime',
        });

        expect(updatedLobby).toBeTruthy();
        expect(updatedLobby?.players.length).toBe(1);
        expect(updatedLobby?.players[0].socketId).toBe('socket-2');
        expect(updatedLobby?.players[0].name).toBe('Alice');
    });

    it('should suffix duplicate names when a new player joins', () => {
        service.createLobby('lobby-1', {
            socketId: 'socket-1',
            userId: 'user-1',
            name: 'Alice',
        });

        const updatedLobby = service.joinLobby('lobby-1', {
            socketId: 'socket-2',
            userId: 'user-2',
            name: 'Alice',
        });

        expect(updatedLobby?.players.map((player) => player.name)).toEqual(['Alice', 'Alice-2']);
    });

    it('should keep an assigned suffix even if the base name becomes available later', () => {
        service.createLobby('lobby-1', {
            socketId: 'socket-1',
            userId: 'user-1',
            name: 'Alice',
        });

        service.joinLobby('lobby-1', {
            socketId: 'socket-2',
            userId: 'user-2',
            name: 'Alice',
        });

        service.leaveLobby('lobby-1', 'socket-1');

        const updatedLobby = service.joinLobby('lobby-1', {
            socketId: 'socket-3',
            userId: 'user-2',
            name: 'Alice',
        });

        expect(updatedLobby?.players.map((player) => player.name)).toEqual(['Alice-2']);
    });

    it('should add a virtual player when lobby has room', () => {
        service.createLobby('lobby-1', {
            socketId: 'socket-1',
            userId: 'user-1',
            name: 'Alice',
        });

        const updatedLobby = service.addVirtualPlayer('lobby-1');

        expect(updatedLobby).toBeTruthy();
        expect(updatedLobby?.players.length).toBe(2);
        expect(updatedLobby?.players[1].userId.startsWith('jv-')).toBe(true);
        expect(updatedLobby?.players[1].name).toBe('JV-1');
        expect(updatedLobby?.players[1].avatar).toContain('assets/avatars/');
    });

    it('should not add a virtual player when lobby is full', () => {
        const createdLobby = service.createLobby(
            'lobby-1',
            {
                socketId: 'socket-1',
                userId: 'user-1',
                name: 'Alice',
            },
            1,
        );
        createdLobby.locked = true;

        const updatedLobby = service.addVirtualPlayer('lobby-1');

        expect(updatedLobby).toBeNull();
        expect(service.getLobby('lobby-1')?.players.length).toBe(1);
    });

    it('should stay locked at max players and unlock only after a player leaves', () => {
        service.createLobby(
            'lobby-1',
            {
                socketId: 'socket-1',
                userId: 'user-1',
                name: 'Alice',
            },
            2,
        );

        const fullLobby = service.joinLobby('lobby-1', {
            socketId: 'socket-2',
            userId: 'user-2',
            name: 'Bob',
        });

        expect(fullLobby).toBeTruthy();
        expect(fullLobby?.locked).toBe(true);

        const unlockAttemptAtMax = service.unlockLobby('lobby-1');
        expect(unlockAttemptAtMax).toBeTruthy();
        expect(unlockAttemptAtMax?.locked).toBe(true);

        const afterLeave = service.leaveLobby('lobby-1', 'socket-2');
        expect(afterLeave).toBeTruthy();
        expect(afterLeave?.locked).toBe(false);
    });
});
