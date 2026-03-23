import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { AdminGateway } from './admin.gateway';
import { AdminEvents } from './admin.gateway.events';

describe('AdminGateway', () => {
    let gateway: AdminGateway;
    let logger: Logger;
    let mockServer: Partial<Server>;

    beforeEach(async () => {
        mockServer = {
            emit: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AdminGateway,
                {
                    provide: Logger,
                    useValue: {
                        log: jest.fn(),
                    },
                },
            ],
        }).compile();

        gateway = module.get<AdminGateway>(AdminGateway);
        logger = module.get<Logger>(Logger);
        Object.defineProperty(gateway, 'server', { value: mockServer as Server });
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    describe('handleConnection', () => {
        it('should log connection', () => {
            const mockSocket = { id: 'test-socket-id' } as Socket;
            gateway.handleConnection(mockSocket);
            expect(logger.log).toHaveBeenCalledWith(`Admin connexion par l'utilisateur avec id : ${mockSocket.id}`);
        });
    });

    describe('handleDisconnect', () => {
        it('should log disconnection', () => {
            const mockSocket = { id: 'test-socket-id' } as Socket;
            gateway.handleDisconnect(mockSocket);
            expect(logger.log).toHaveBeenCalledWith(`Admin deconnexion par l'utilisateur avec id : ${mockSocket.id}`);
        });
    });

    describe('notifyGamesUpdated', () => {
        it('should emit gamesUpdated event', () => {
            gateway.notifyGamesUpdated();
            expect(mockServer.emit).toHaveBeenCalledWith(AdminEvents.GamesUpdated);
        });
    });
});
