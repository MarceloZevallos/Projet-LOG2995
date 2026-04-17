import { LobbyGateway } from '@app/gateways/lobby/lobby.gateway';
import { HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Response } from 'express';
import { LobbyController } from './lobby.controller';

describe('LobbyController', () => {
    let controller: LobbyController;
    const mockLeaveLobbyExternally = jest.fn();

    beforeEach(async () => {
        mockLeaveLobbyExternally.mockReset();

        const module = await Test.createTestingModule({
            providers: [
                LobbyController,
                {
                    provide: LobbyGateway,
                    useValue: {
                        leaveLobbyExternally: mockLeaveLobbyExternally,
                    },
                },
            ],
        }).compile();

        controller = module.get(LobbyController);
    });

    it('leaveLobby() should acknowledge unload requests and delegate the leave to the lobby gateway', async () => {
        const response = createResponseMock();

        await controller.leaveLobby({ lobbyId: 'room-1', userId: 'host' }, response);

        expect(mockLeaveLobbyExternally).toHaveBeenCalledWith('room-1', 'host');
        expect(response.status).toHaveBeenCalledWith(HttpStatus.ACCEPTED);
        expect(response.json).toHaveBeenCalledWith({ ok: true });
    });
});

function createResponseMock(): Response {
    const response = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
    };

    return response as unknown as Response;
}
