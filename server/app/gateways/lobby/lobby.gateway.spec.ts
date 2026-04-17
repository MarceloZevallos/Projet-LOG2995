import { LOBBY_EVENTS, LOBBY_REASONS } from '@app/constants/lobby.constants';
import { JoinEvents } from '@app/gateways/join/join.gateway.events';
import { LobbyJoinableGameSyncService } from '@app/gateways/lobby/lobby-joinable-game-sync.service';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { LobbyService } from '@app/services/lobby/lobby.service';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { LobbyGateway } from './lobby.gateway';

describe('LobbyGateway', () => {
    let gateway: LobbyGateway;
    let lobbyService: {
        addVirtualPlayer: jest.Mock;
        allocateLobbyId: jest.Mock;
        canCreateLobby: jest.Mock;
        canStart: jest.Mock;
        closeLobby: jest.Mock;
        createLobby: jest.Mock;
        entries: jest.Mock;
        getLobby: jest.Mock;
        joinLobby: jest.Mock;
        leaveLobby: jest.Mock;
        lockLobby: jest.Mock;
        unlockLobby: jest.Mock;
    };
    let joinableGameService: {
        getJoinableGame: jest.Mock;
        deleteJoinableGameByRoomId: jest.Mock;
        leaveJoinableGame: jest.Mock;
        transferSocketSelections: jest.Mock;
    };
    let logger: { log: jest.Mock; warn: jest.Mock };
    let roomEmitter: { emit: jest.Mock };
    let mockServer: { emit: jest.Mock; to: jest.Mock };

    beforeEach(async () => {
        roomEmitter = { emit: jest.fn() };
        mockServer = {
            emit: jest.fn(),
            to: jest.fn().mockReturnValue(roomEmitter),
        };
        lobbyService = {
            addVirtualPlayer: jest.fn(),
            allocateLobbyId: jest.fn(),
            canCreateLobby: jest.fn(),
            canStart: jest.fn(),
            closeLobby: jest.fn(),
            createLobby: jest.fn(),
            entries: jest.fn(),
            getLobby: jest.fn(),
            joinLobby: jest.fn(),
            leaveLobby: jest.fn(),
            lockLobby: jest.fn(),
            unlockLobby: jest.fn(),
        };
        joinableGameService = {
            getJoinableGame: jest.fn(),
            deleteJoinableGameByRoomId: jest.fn(),
            leaveJoinableGame: jest.fn(),
            transferSocketSelections: jest.fn(),
        };
        logger = {
            log: jest.fn(),
            warn: jest.fn(),
        };

        const module = await Test.createTestingModule({
            providers: [
                LobbyGateway,
                LobbyJoinableGameSyncService,
                { provide: LobbyService, useValue: lobbyService },
                { provide: JoinableGameService, useValue: joinableGameService },
                { provide: Logger, useValue: logger },
            ],
        }).compile();

        gateway = module.get(LobbyGateway);
        Object.defineProperty(gateway, 'server', { value: mockServer as unknown as Server });
        Object.defineProperty(gateway as object, 'logger', { value: logger });
    });

    it('should swallow joinable game cleanup errors on player disconnect', async () => {
        lobbyService.entries.mockReturnValue([
            [
                'room-joinable-1',
                {
                    players: [{ socketId: 'socket-1', userId: 'user-1', name: 'Alice', isOrganizer: false }],
                },
            ],
        ]);
        lobbyService.leaveLobby.mockReturnValue({
            players: [],
            locked: false,
        });
        joinableGameService.leaveJoinableGame.mockRejectedValue(new Error('write ECONNRESET'));

        await expect(gateway.handleDisconnect({ id: 'socket-1' } as unknown as Socket)).resolves.toBeUndefined();

        expect(lobbyService.leaveLobby).toHaveBeenCalledWith('room-joinable-1', 'socket-1');
        expect(joinableGameService.leaveJoinableGame).toHaveBeenCalledWith('joinable-1', 'socket-1');
        expect(roomEmitter.emit).toHaveBeenCalledWith(LOBBY_EVENTS.playerRemoved, {
            userId: 'user-1',
            name: 'Alice',
            reason: LOBBY_REASONS.disconnected,
        });
        expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('write ECONNRESET'));
        expect(mockServer.emit).not.toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });

    it('should swallow joinable game deletion errors on organizer disconnect', async () => {
        lobbyService.entries.mockReturnValue([
            [
                'room-joinable-2',
                {
                    players: [{ socketId: 'socket-2', userId: 'user-2', name: 'Bob', isOrganizer: true }],
                },
            ],
        ]);
        joinableGameService.deleteJoinableGameByRoomId.mockRejectedValue(new Error('write ECONNRESET'));

        await expect(gateway.handleDisconnect({ id: 'socket-2' } as unknown as Socket)).resolves.toBeUndefined();

        expect(lobbyService.closeLobby).toHaveBeenCalledWith('room-joinable-2');
        expect(joinableGameService.deleteJoinableGameByRoomId).toHaveBeenCalledWith('room-joinable-2');
        expect(roomEmitter.emit).toHaveBeenCalledWith(
            LOBBY_EVENTS.cancelled,
            expect.objectContaining({
                lobbyId: 'room-joinable-2',
                reason: LOBBY_REASONS.organizerDisconnected,
                message: 'Bob a quitte la salle; la partie est annulee.',
            }),
        );
        expect(roomEmitter.emit).toHaveBeenCalledWith(LOBBY_EVENTS.closed, { lobbyId: 'room-joinable-2' });
        expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('write ECONNRESET'));
        expect(mockServer.emit).not.toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });

    it('should cancel the room when the organizer leaves from an unload request', async () => {
        lobbyService.getLobby.mockReturnValue({
            id: 'room-joinable-external',
            players: [{ socketId: 'socket-host', userId: 'host', name: 'Host', isOrganizer: true }],
            locked: false,
            maxPlayers: 4,
        });
        joinableGameService.deleteJoinableGameByRoomId.mockResolvedValue(undefined);

        await expect(gateway.leaveLobbyExternally('room-joinable-external', 'host')).resolves.toBeUndefined();

        expect(lobbyService.closeLobby).toHaveBeenCalledWith('room-joinable-external');
        expect(roomEmitter.emit).toHaveBeenCalledWith(
            LOBBY_EVENTS.cancelled,
            expect.objectContaining({ lobbyId: 'room-joinable-external', reason: LOBBY_REASONS.organizerDisconnected }),
        );
        expect(roomEmitter.emit).toHaveBeenCalledWith(LOBBY_EVENTS.closed, { lobbyId: 'room-joinable-external' });
        expect(joinableGameService.deleteJoinableGameByRoomId).toHaveBeenCalledWith('room-joinable-external');
    });

    it('should notify joinable game updates when a room-backed lobby is created', async () => {
        const client = { id: 'socket-3', join: jest.fn() } as unknown as Socket;
        const createdLobby = {
            id: 'room-joinable-3',
            players: [{ socketId: 'socket-3', userId: 'user-3', name: 'Cleo', isOrganizer: true }],
            locked: false,
            maxPlayers: 4,
        };
        lobbyService.canCreateLobby.mockReturnValue(true);
        lobbyService.allocateLobbyId.mockReturnValue('room-joinable-3');
        lobbyService.createLobby.mockReturnValue(createdLobby);
        joinableGameService.transferSocketSelections.mockResolvedValue(undefined);

        await expect(
            gateway.handleCreate(client, { lobbyId: 'room-joinable-3', userId: 'user-3', name: 'Cleo', joinSocketId: 'join-1' }),
        ).resolves.toEqual({ status: 'ok', lobby: createdLobby });

        expect(client.join).toHaveBeenCalledWith('room-joinable-3');
        expect(mockServer.emit).toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });

    it('should derive maxPlayers from room-backed joinable game data when available', async () => {
        const client = { id: 'socket-6', join: jest.fn() } as unknown as Socket;
        const createdLobby = {
            id: 'room-joinable-6',
            players: [{ socketId: 'socket-6', userId: 'user-6', name: 'Faye', isOrganizer: true }],
            locked: false,
            maxPlayers: 6,
        };
        lobbyService.canCreateLobby.mockReturnValue(true);
        lobbyService.allocateLobbyId.mockReturnValue('room-joinable-6');
        lobbyService.createLobby.mockReturnValue(createdLobby);
        joinableGameService.getJoinableGame.mockResolvedValue({
            roomId: 'room-joinable-6',
            game: {
                _id: 'joinable-6',
                description: 'desc',
                grid: Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => 0)),
                isHidden: false,
                lastModified: new Date('2026-01-01T00:00:00'),
                listIndex: 0,
                mode: 1,
                name: 'Large map',
                previewImage: '',
                size: 2,
            },
            playerSocketIds: [],
            characterCreationSocketIds: [],
            selectedAvatars: [],
            reservedAvatars: [],
        });
        joinableGameService.transferSocketSelections.mockResolvedValue(undefined);

        await expect(
            gateway.handleCreate(client, { lobbyId: 'room-joinable-6', userId: 'user-6', name: 'Faye', maxPlayers: 2, joinSocketId: 'join-6' }),
        ).resolves.toEqual({ status: 'ok', lobby: createdLobby });
        const SOCKET = 6;
        expect(lobbyService.createLobby).toHaveBeenCalledWith(
            'room-joinable-6',
            { socketId: 'socket-6', userId: 'user-6', name: 'Faye', avatar: undefined },
            SOCKET,
            undefined,
            'classic',
        );
    });

    it('should notify joinable game updates when a player joins a room-backed lobby', async () => {
        const client = { id: 'socket-4', join: jest.fn() } as unknown as Socket;
        const updatedLobby = {
            id: 'room-joinable-4',
            players: [
                { socketId: 'socket-org', userId: 'user-org', name: 'Org', isOrganizer: true },
                { socketId: 'socket-4', userId: 'user-4', name: 'Dana' },
            ],
            locked: false,
            maxPlayers: 4,
        };
        lobbyService.getLobby.mockReturnValue({
            ...updatedLobby,
            players: [{ socketId: 'socket-org', userId: 'user-org', name: 'Org', isOrganizer: true }],
        });
        lobbyService.joinLobby.mockReturnValue(updatedLobby);
        joinableGameService.transferSocketSelections.mockResolvedValue(undefined);

        await expect(
            gateway.handleJoin(client, {
                lobbyId: 'room-joinable-4',
                userId: 'user-4',
                name: 'Dana',
                joinSocketId: 'join-4',
            }),
        ).resolves.toEqual({ status: 'ok', lobby: updatedLobby });

        expect(client.join).toHaveBeenCalledWith('room-joinable-4');

        expect(mockServer.emit).toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });

    it('should notify joinable game updates when a room-backed lobby is locked', () => {
        const client = { id: 'socket-org' } as unknown as Socket;
        const updatedLobby = {
            id: 'room-joinable-5',
            players: [{ socketId: 'socket-org', userId: 'user-org', name: 'Org', isOrganizer: true }],
            locked: true,
            maxPlayers: 4,
        };
        lobbyService.getLobby.mockReturnValue(updatedLobby);
        lobbyService.lockLobby.mockReturnValue(updatedLobby);

        expect(gateway.handleLock(client, { lobbyId: 'room-joinable-5' })).toEqual({ status: 'ok' });

        expect(roomEmitter.emit).toHaveBeenCalledWith(LOBBY_EVENTS.state, updatedLobby);
        expect(mockServer.emit).toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });

    it('should soft delete the joinable game when the organizer starts the match', async () => {
        lobbyService.getLobby.mockReturnValue({
            id: 'room-joinable-7',
            players: [{ socketId: 'socket-7', userId: 'user-7', name: 'Cleo', isOrganizer: true }],
        });
        lobbyService.canStart.mockReturnValue(true);
        joinableGameService.deleteJoinableGameByRoomId.mockResolvedValue(undefined);

        await expect(gateway.handleStart({ id: 'socket-7' } as unknown as Socket, { lobbyId: 'room-joinable-7' })).resolves.toEqual({
            status: 'ok',
        });

        expect(roomEmitter.emit).toHaveBeenCalledWith(LOBBY_EVENTS.startGame, { lobbyId: 'room-joinable-7' });
        expect(joinableGameService.deleteJoinableGameByRoomId).toHaveBeenCalledWith('room-joinable-7');
        expect(mockServer.emit).toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });
});
