import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { JoinGateway } from './join.gateway';
import { JoinEvents } from './join.gateway.events';

describe('JoinGateway', () => {
    let gateway: JoinGateway;
    let joinableGameService: jest.Mocked<JoinableGameService>;
    let mockServer: { emit: jest.Mock; to: jest.Mock };

    beforeEach(async () => {
        mockServer = {
            emit: jest.fn(),
            to: jest.fn().mockReturnValue({ emit: jest.fn() }),
        };

        const module = await Test.createTestingModule({
            providers: [
                JoinGateway,
                {
                    provide: Logger,
                    useValue: { log: jest.fn() },
                },
                {
                    provide: JoinableGameService,
                    useValue: {
                        joinCharacterCreation: jest.fn(),
                        reserveAvatar: jest.fn(),
                        removeSocketSelections: jest.fn(),
                    },
                },
            ],
        }).compile();

        gateway = module.get(JoinGateway);

        joinableGameService = module.get(JoinableGameService) as jest.Mocked<JoinableGameService>;

        Object.defineProperty(gateway, 'server', { value: mockServer as unknown as Server });
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    it('handleDisconnect should remove socket selections and notify', async () => {
        joinableGameService.removeSocketSelections.mockResolvedValue([]);
        const socket = { id: 'socket-1' } as Socket;

        gateway.handleDisconnect(socket);
        await Promise.resolve();

        expect(joinableGameService.removeSocketSelections).toHaveBeenCalledWith('socket-1');
        expect(mockServer.emit).toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });

    it('joinRoom should join the room', () => {
        const socket = { join: jest.fn() } as unknown as Socket;

        gateway.joinRoom(socket, 'room-1');

        expect(socket.join).toHaveBeenCalledWith('room-1');
    });

    it('joinCharacterCreation should notify room and games list', async () => {
        const socket = { id: 'socket-1', join: jest.fn() } as unknown as Socket;
        joinableGameService.joinCharacterCreation.mockResolvedValue({
            roomId: 'room-1',
            selectedAvatars: [],
            reservedAvatars: [],
        } as never);

        await gateway.joinCharacterCreation(socket, { joinableGameId: 'join-1' });

        expect(socket.join).toHaveBeenCalledWith('characters-room-1');
        expect(mockServer.to).toHaveBeenCalledWith('characters-room-1');

        expect(mockServer.emit).toHaveBeenCalledWith(JoinEvents.JoinableGamesUpdated);
    });

    it('updateReservedAvatars should emit reserved avatars updated', async () => {
        joinableGameService.reserveAvatar.mockResolvedValue({
            roomId: 'room-1',
            selectedAvatars: [],
            reservedAvatars: [],
        } as never);

        await gateway.updateReservedAvatars({} as Socket, { joinableGameId: 'join-1', selectedAvatar: 'a.png' });

        expect(mockServer.to).toHaveBeenCalledWith('characters-room-1');
    });

    it('should emit joinable game full and reserved avatar updates', () => {
        gateway.notifyJoinableGameFull('join-1');
        gateway.notifyReservedAvatarsUpdated('room-1', { selectedAvatars: [], reservedAvatars: [] });

        expect(mockServer.emit).toHaveBeenCalledWith(JoinEvents.JoinableGameFull, 'join-1');
        expect(mockServer.to).toHaveBeenCalledWith('characters-room-1');
    });
});
