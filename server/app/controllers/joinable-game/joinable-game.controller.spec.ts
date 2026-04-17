import { JoinGateway } from '@app/gateways/join/join.gateway';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { JoinableGameAvailability } from '@common/joinable-game';
import { HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Response } from 'express';
import { JoinableGameController } from './joinable-game.controller';

describe('JoinableGameController', () => {
    let controller: JoinableGameController;
    let joinableGameService: jest.Mocked<JoinableGameService>;
    let joinGateway: { notifyJoinableGamesUpdated: jest.Mock };

    const makeRes = () => ({
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis(),
    } as unknown as Response);

    const baseGame = {
        _id: 'game-1',
        name: 'Game',
        description: 'desc',
        size: 10,
        mode: 1,
        grid: [],
        listIndex: 0,
        isHidden: false,
        lastModified: new Date(),
        objects: { spawn: [] },
        previewImage: '',
    };

    const makeJoinableGame = (overrides: Record<string, unknown> = {}) => ({
        _id: 'join-1',
        game: baseGame,
        roomId: 'room-1',
        playerSocketIds: [],
        characterCreationSocketIds: [],
        selectedAvatars: [],
        reservedAvatars: [],
        ...overrides,
    });

    beforeEach(async () => {
        joinGateway = { notifyJoinableGamesUpdated: jest.fn() };

        const module = await Test.createTestingModule({
            controllers: [JoinableGameController],
            providers: [
                {
                    provide: JoinableGameService,
                    useValue: {
                        getAllJoinableGames: jest.fn(),
                        getJoinableGame: jest.fn(),
                        getJoinableGameAvailability: jest.fn(),
                        addJoinableGame: jest.fn(),
                        joinJoinableGame: jest.fn(),
                        deleteJoinableGame: jest.fn(),
                    },
                },
                { provide: JoinGateway, useValue: joinGateway },
            ],
        }).compile();

        controller = module.get(JoinableGameController);
        joinableGameService = module.get(JoinableGameService) as jest.Mocked<JoinableGameService>;
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    it('allGames should return joinable games', async () => {
        const res = makeRes();
        const data = [makeJoinableGame()];
        joinableGameService.getAllJoinableGames.mockResolvedValue(data as never);

        await controller.allGames(res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith(data);
    });

    it('joinableGameStatus should return the joinableGame,s availability', async () => {
        const res = makeRes();
        const availability: JoinableGameAvailability = { available: true, joinableGame: makeJoinableGame() as never };
        joinableGameService.getJoinableGameAvailability.mockResolvedValue(availability as never);

        await controller.joinableGameStatus('id-1', undefined, res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith(availability);
    });

    it('addJoinableGame should notify and return created joinable game', async () => {
        const res = makeRes();
        const created = makeJoinableGame();
        joinableGameService.addJoinableGame.mockResolvedValue(created as never);

        await controller.addJoinableGame({ game: baseGame } as never, res);

        expect(joinGateway.notifyJoinableGamesUpdated).toHaveBeenCalled();

        expect(res.status).toHaveBeenCalledWith(HttpStatus.CREATED);
        expect(res.json).toHaveBeenCalledWith(created);
    });

    it('joinJoinableGame should return conflict when full of players', async () => {
        const res = makeRes();
        const fullGame = makeJoinableGame({ playerSocketIds: ['a', 'b'] });
        joinableGameService.getJoinableGame.mockResolvedValue(fullGame as never);

        await controller.joinJoinableGame('id-1', { playerSocketId: 's1', selectedAvatar: 'a.png' } as never, res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'La partie joignable est complete.' }));
    });

    it('joinJoinableGame should return conflict when avatar already selected', async () => {
        const res = makeRes();
        const game = makeJoinableGame({ selectedAvatars: [{ socketId: 's1', avatar: 'a.png' }] });
        joinableGameService.getJoinableGame.mockResolvedValue(game as never);

        await controller.joinJoinableGame('id-1', { playerSocketId: 's2', selectedAvatar: 'a.png' } as never, res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Le personnage a deja ete selectionne.' }));
    });

    it('joinJoinableGame should join game and notify', async () => {
        const res = makeRes();
        const game = makeJoinableGame();
        joinableGameService.getJoinableGame.mockResolvedValue(game as never);
        joinableGameService.joinJoinableGame.mockResolvedValue(game as never);

        await controller.joinJoinableGame('id-1', { playerSocketId: 's1', selectedAvatar: 'a.png' } as never, res);

        expect(joinGateway.notifyJoinableGamesUpdated).toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith(game);
    });

    it('deleteJoinableGame should notify and return ok', async () => {
        const res = makeRes();
        joinableGameService.deleteJoinableGame.mockResolvedValue();

        await controller.deleteJoinableGame('id-1', res);
        expect(joinGateway.notifyJoinableGamesUpdated).toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(HttpStatus.NO_CONTENT);
    });

});
