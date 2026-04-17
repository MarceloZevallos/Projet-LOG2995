import { VIRTUAL_PLAYER_NAMES } from '@app/constants/lobby.constants';
import { LobbyService } from './lobby.service';

const MAX_CTF_PLAYERS = 4;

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
        expect(VIRTUAL_PLAYER_NAMES).toContain(updatedLobby?.players[1].name as (typeof VIRTUAL_PLAYER_NAMES)[number]);
        expect(updatedLobby?.players[1].avatar).toContain('assets/avatars/');
        expect(updatedLobby?.players[1].virtualProfile).toBe('aggressive');
        expect(['health', 'speed']).toContain(updatedLobby?.players[1].virtualBonuses?.attribute);
        expect(['attack', 'defense']).toContain(updatedLobby?.players[1].virtualBonuses?.combat);
    });

    it('should add a defensive virtual player when requested', () => {
        service.createLobby('lobby-1', {
            socketId: 'socket-1',
            userId: 'user-1',
            name: 'Alice',
        });

        const updatedLobby = service.addVirtualPlayer('lobby-1', 'defensive');

        expect(updatedLobby).toBeTruthy();
        expect(updatedLobby?.players.length).toBe(2);
        expect(updatedLobby?.players[1].virtualProfile).toBe('defensive');
    });

    it('should avoid assigning an avatar already used in the lobby to a virtual player', () => {
        service.createLobby('lobby-1', {
            socketId: 'socket-1',
            userId: 'user-1',
            name: 'Alice',
            avatar: 'assets/avatars/Zeus.png',
        });

        const updatedLobby = service.addVirtualPlayer('lobby-1');

        expect(updatedLobby).toBeTruthy();
        expect(updatedLobby?.players[1].avatar).not.toBe('assets/avatars/Zeus.png');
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

    it('should not allow joining a locked lobby', () => {
        const createdLobby = service.createLobby(
            'lobby-1',
            {
                socketId: 'socket-1',
                userId: 'user-1',
                name: 'Alice',
            },
            2,
        );
        createdLobby.locked = true;

        const joinResult = service.joinLobby('lobby-1', {
            socketId: 'socket-2',
            userId: 'user-2',
            name: 'Bob',
        });

        expect(joinResult).toBeNull();
        expect(service.getLobby('lobby-1')?.players.length).toBe(1);
    });

    it('should lock at max players and unlock automatically after a player leaves', () => {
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

        const afterLeave = service.leaveLobby('lobby-1', 'socket-2');
        expect(afterLeave).toBeTruthy();
        expect(afterLeave?.locked).toBe(false);
    });

    it('should allow game start in CTF only with an even number of players', () => {
        service.createLobby('lobby-ctf', { socketId: 'socket-1', userId: 'user-1', name: 'Alice' }, MAX_CTF_PLAYERS, undefined, 'ctf');

        service.joinLobby('lobby-ctf', { socketId: 'socket-2', userId: 'user-2', name: 'Bob' });
        expect(service.canStart('lobby-ctf')).toBe(true); // 2 players (even)

        service.joinLobby('lobby-ctf', { socketId: 'socket-3', userId: 'user-3', name: 'Carol' });
        expect(service.canStart('lobby-ctf')).toBe(false); // 3 players (odd)

        service.joinLobby('lobby-ctf', { socketId: 'socket-4', userId: 'user-4', name: 'Dave' });
        expect(service.canStart('lobby-ctf')).toBe(true); // 4 players (even)
    });

    it('should allow game start in classic with at least the minimum number of players', () => {
        service.createLobby('lobby-classic', { socketId: 'socket-1', userId: 'user-1', name: 'Alice' }, MAX_CTF_PLAYERS, undefined, 'classic');

        expect(service.canStart('lobby-classic')).toBe(false);
        service.joinLobby('lobby-classic', { socketId: 'socket-2', userId: 'user-2', name: 'Bob' });
        expect(service.canStart('lobby-classic')).toBe(true);
    });

    it('should keep a lobby manually locked until it is explicitly unlocked', () => {
        service.createLobby('lobby-1', {
            socketId: 'socket-1',
            userId: 'user-1',
            name: 'Alice',
        });
        service.joinLobby('lobby-1', {
            socketId: 'socket-2',
            userId: 'user-2',
            name: 'Bob',
        });

        const lockedLobby = service.lockLobby('lobby-1');
        expect(lockedLobby?.locked).toBe(true);

        const afterLeave = service.leaveLobby('lobby-1', 'socket-2');
        expect(afterLeave?.locked).toBe(true);

        const unlockedLobby = service.unlockLobby('lobby-1');
        expect(unlockedLobby?.locked).toBe(false);
    });
});
