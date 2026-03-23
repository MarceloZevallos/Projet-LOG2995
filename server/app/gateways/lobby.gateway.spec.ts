import { JoinEvents } from '@app/gateways/join/join.gateway.events';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { LobbyService } from '@app/services/lobby.service';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { LobbyGateway } from './lobby.gateway';
import { LOBBY_EVENTS, LOBBY_REASONS } from '@app/constants/lobby.constants';

describe('LobbyGateway', () => {
    let gateway: LobbyGateway;
    let lobbyService: {
        entries: jest.Mock;
        closeLobby: jest.Mock;
        leaveLobby: jest.Mock;
        getLobby: jest.Mock;
    };
    let joinableGameService: {
        leaveJoinableGame: jest.Mock;
        deleteJoinableGameByRoomId: jest.Mock;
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
            entries: jest.fn(),
            closeLobby: jest.fn(),
            leaveLobby: jest.fn(),
            getLobby: jest.fn(),
        };
        joinableGameService = {
            leaveJoinableGame: jest.fn(),
            deleteJoinableGameByRoomId: jest.fn(),
            transferSocketSelections: jest.fn(),
        };
        logger = {
            log: jest.fn(),
            warn: jest.fn(),
        };

        const module = await Test.createTestingModule({
            providers: [
                LobbyGateway,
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

        await expect(gateway.handleDisconnect({ id: 'socket-1' } as Socket)).resolves.toBeUndefined();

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

        await expect(gateway.handleDisconnect({ id: 'socket-2' } as Socket)).resolves.toBeUndefined();

        expect(lobbyService.closeLobby).toHaveBeenCalledWith('room-joinable-2');
        expect(joinableGameService.deleteJoinableGameByRoomId).toHaveBeenCalledWith('room-joinable-2');
        expect(roomEmitter.emit).toHaveBeenCalledWith(
            LOBBY_EVENTS.cancelled,
            expect.objectContaining({ lobbyId: 'room-joinable-2', reason: LOBBY_REASONS.organizerDisconnected }),
        );
        expect(roomEmitter.emit).toHaveBeenCalledWith(LOBBY_EVENTS.closed, { lobbyId: 'room-joinable-2' });
        expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('write ECONNRESET'));
        expect(mockServer.emit).not.toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });
});
