import { AdminGateway } from '@app/gateways/admin/admin.gateway';
import { GameGateway } from '@app/gateways/game/game.gateway';
import { Game } from '@app/model/database/game';
import { CreateGameDto } from '@app/model/dto/game/create-game.dto';
import { GameService } from '@app/services/game/game.service';
import { HttpException, HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Response } from 'express';
import { createStubInstance, SinonStubbedInstance } from 'sinon';
import { GameController } from './game.controller';
import * as gridVerifier from './grid.verifier';

const makeCreateGameDto = (o: Partial<CreateGameDto> = {}): CreateGameDto => ({
    name: 'Test game',
    description: 'desc',
    size: 10,
    mode: 1,
    grid: [[1, 1], [1, 1]],
    isDeleted: false,
    isHidden: true,
    listIndex: 0,
    lastModified: new Date(),
    objects: {
        spawn: [{ row: 0, col: 0 }, { row: 1, col: 1 }],
        attackSanctuaries: [],
        healthSanctuaries: [],
    },
    previewImage: '',
    ...o,
});

interface ResponseMock extends Response {
    json: jest.Mock;
    send: jest.Mock;
    status: jest.Mock;
}

const createResponseMock = (): ResponseMock => {
    const response = {} as ResponseMock;
    response.status = jest.fn().mockReturnValue(response);
    response.json = jest.fn().mockReturnValue(response);
    response.send = jest.fn().mockReturnValue(response);
    return response;
};

describe('GameController', () => {
    let controller: GameController;
    let gameService: SinonStubbedInstance<GameService>;
    let mockNotifyGamesUpdated: jest.Mock;
    let mockLeaveSessionExternally: jest.Mock;

    beforeEach(async () => {
        gameService = createStubInstance(GameService);
        mockNotifyGamesUpdated = jest.fn();
        mockLeaveSessionExternally = jest.fn();

        const module = await Test.createTestingModule({
            controllers: [GameController],
            providers: [
                { provide: GameService, useValue: gameService },
                { provide: AdminGateway, useValue: { notifyGamesUpdated: mockNotifyGamesUpdated } },
                { provide: GameGateway, useValue: { leaveSessionExternally: mockLeaveSessionExternally } },
            ],
        }).compile();

        controller = module.get<GameController>(GameController);

        jest.spyOn(gridVerifier, 'validateTerrainCoverage').mockImplementation(() => ({
            ok: true,
            coverage: 1,
        }));
        jest.spyOn(gridVerifier, 'validateTerrainAccessibility').mockImplementation(() => ({
            ok: true,
            unreachableCount: 0,
            sample: [],
        }));
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    it('allGames() should return every stored game', async () => {
        const fakeGames = [new Game(), new Game()];
        gameService.getAllGames.resolves(fakeGames);
        const res = createResponseMock();

        await controller.allGames(res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith(fakeGames);
    });

    it('allGames() should forward the service error when fetching games fails', async () => {
        gameService.getAllGames.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));
        const res = createResponseMock();

        await controller.allGames(res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
        expect(res.json).toHaveBeenCalledWith({ message: 'Not found' });
    });

    it('getGameById() should return the requested game', async () => {
        const fakeGame = new Game();
        gameService.getGame.resolves(fakeGame);
        const res = createResponseMock();

        await controller.getGameById('', res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith(fakeGame);
    });

    it('getGameById() should forward the service error when fetching the game fails', async () => {
        gameService.getGame.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));
        const res = createResponseMock();

        await controller.getGameById('id', res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
        expect(res.json).toHaveBeenCalledWith({ message: 'Not found' });
    });

    it('addGame() should create the game and notify the admin gateway', async () => {
        const created = new Game();
        gameService.addGame.resolves(created);
        const res = createResponseMock();

        await controller.addGame(makeCreateGameDto(), res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.CREATED);
        expect(res.json).toHaveBeenCalledWith(created);
        expect(mockNotifyGamesUpdated).toHaveBeenCalled();
    });

    it('addGame() should forward the service error when creation fails', async () => {
        gameService.addGame.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));
        const res = createResponseMock();

        await controller.addGame(makeCreateGameDto(), res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
        expect(res.json).toHaveBeenCalledWith({ message: 'Not found' });
    });

    it('modifyGame() should update the game and notify the admin gateway', async () => {
        jest.spyOn(gridVerifier, 'validateTerrainCoverage').mockImplementation(() => ({ ok: true, coverage: 1 }));

        const updated = new Game();
        gameService.modifyGame.resolves(updated);
        const res = createResponseMock();

        await controller.modifyGame('id123', makeCreateGameDto(), res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith(updated);
        expect(mockNotifyGamesUpdated).toHaveBeenCalled();
    });

    it('modifyGame() should forward the service error when the update fails', async () => {
        gameService.modifyGame.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));
        const res = createResponseMock();

        await controller.modifyGame('id123', makeCreateGameDto(), res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
        expect(res.json).toHaveBeenCalledWith({ message: 'Not found' });
    });

    it('deleteGame() should delete the game and notify the admin gateway', async () => {
        gameService.deleteGame.resolves();
        const res = createResponseMock();

        await controller.deleteGame('id123', res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.NO_CONTENT);
        expect(res.send).toHaveBeenCalled();
        expect(mockNotifyGamesUpdated).toHaveBeenCalled();
    });

    it('deleteGame() should forward the service error when deletion fails', async () => {
        gameService.deleteGame.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));
        const res = createResponseMock();

        await controller.deleteGame('', res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
        expect(res.json).toHaveBeenCalledWith({ message: 'Not found' });
    });

    it('leaveGameSession() should acknowledge unload requests and delegate the leave to the game gateway', async () => {
        const res = createResponseMock();

        await controller.leaveGameSession({ partyId: 'party-test', playerId: 'host' }, res);

        expect(mockLeaveSessionExternally).toHaveBeenCalledWith('party-test', 'host');
        expect(res.status).toHaveBeenCalledWith(HttpStatus.ACCEPTED);
        expect(res.json).toHaveBeenCalledWith({ ok: true });
    });

    it('addGame() should reject insufficient terrain coverage before calling the service', async () => {
        jest.spyOn(gridVerifier, 'validateTerrainCoverage').mockImplementation(() => ({ ok: false, coverage: 0.12 }));
        const res = createResponseMock();

        await controller.addGame(makeCreateGameDto(), res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
        expect(res.json).toHaveBeenCalledWith({
            message: 'GAME_INVALID',
            reasons: [{ code: 'TERRAIN_COVERAGE_INSUFFICIENT', details: '12% < 50%' }],
        });
        expect(gameService.addGame.called).toBe(false);
        expect(mockNotifyGamesUpdated).not.toHaveBeenCalled();
    });

    it('addGame() should reject inaccessible terrain before calling the service', async () => {
        jest.spyOn(gridVerifier, 'validateTerrainCoverage').mockImplementation(() => ({
            ok: true,
            coverage: 0.8,
        }));

        jest.spyOn(gridVerifier, 'validateTerrainAccessibility').mockImplementation(() => ({
            ok: false,
            unreachableCount: 3,
            sample: [{ row: 1, col: 2 }],
        }));

        const res = createResponseMock();

        await controller.addGame(makeCreateGameDto(), res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
        expect(res.json).toHaveBeenCalledWith({
            message: 'GAME_INVALID',
            reasons: [{ code: 'INACCESSIBLE_TERRAIN', details: '3 tuiles terrain inaccessibles (ex: (1,2))' }],
        });
        expect(gameService.addGame.called).toBe(false);
        expect(mockNotifyGamesUpdated).not.toHaveBeenCalled();
    });

    it('modifyGame() should reject insufficient terrain coverage before calling the service', async () => {
        jest.spyOn(gridVerifier, 'validateTerrainCoverage').mockImplementation(() => ({ ok: false, coverage: 0.4 }));
        const res = createResponseMock();

        await controller.modifyGame('id123', makeCreateGameDto(), res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
        expect(res.json).toHaveBeenCalledWith({
            message: 'GAME_INVALID',
            reasons: [{ code: 'TERRAIN_COVERAGE_INSUFFICIENT', details: '40% < 50%' }],
        });
        expect(gameService.modifyGame.called).toBe(false);
        expect(mockNotifyGamesUpdated).not.toHaveBeenCalled();
    });
});
