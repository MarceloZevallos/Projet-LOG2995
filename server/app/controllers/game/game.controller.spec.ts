import { Game } from '@app/model/database/game';
import { CreateGameDto } from '@app/model/dto/game/create-game.dto';
import { GameService } from '@app/services/game/game.service';
import { AdminGateway } from '@app/gateways/admin/admin.gateway';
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
    },
    previewImage: '',
    ...o,
});


describe('GameController', () => {
    let controller: GameController;
    let gameService: SinonStubbedInstance<GameService>;
    let mockNotifyGamesUpdated: jest.Mock;

    beforeEach(async () => {
        gameService = createStubInstance(GameService);
        mockNotifyGamesUpdated = jest.fn();

        const module = await Test.createTestingModule({
            controllers: [GameController],
            providers: [
                { provide: GameService, useValue: gameService },
                { provide: AdminGateway, useValue: { notifyGamesUpdated: mockNotifyGamesUpdated } },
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

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    it('allGames() should return all games', async () => {
        const fakeGames = [new Game(), new Game()];
        gameService.getAllGames.resolves(fakeGames);

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.OK);
            return res;
        };
        res.json = (games) => {
            expect(games).toEqual(fakeGames);
            return res;
        };

        await controller.allGames(res);
    });

    it('allGames() should return NOT_FOUND when service unable to fetch games', async () => {
        gameService.getAllGames.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.NOT_FOUND);
            return res;
        };
        res.json = (body) => {
            expect(body.message).toBe('Not found');
            return res;
        };

        await controller.allGames(res);
    });

    it('getGameById() should return the requested game', async () => {
        const fakeGame = new Game();
        gameService.getGame.resolves(fakeGame);

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.OK);
            return res;
        };
        res.json = (games) => {
            expect(games).toEqual(fakeGame);
            return res;
        };

        await controller.getGameById('', res);
    });

    it('getGameById() should return NOT_FOUND when service unable to fetch the game', async () => {
        gameService.getGame.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.NOT_FOUND);
            return res;
        };
        res.json = (body) => {
            expect(body.message).toBe('Not found');
            return res;
        };

        await controller.getGameById('id', res);
    });

    it('addGame() should succeed if service able to add the game', async () => {
        const created = new Game();
        gameService.addGame.resolves(created);

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.CREATED);
            return res;
        };
        res.json = (body) => {
            expect(body).toBe(created);
            return res;
        };

        await controller.addGame(makeCreateGameDto(), res);
        expect(mockNotifyGamesUpdated).toHaveBeenCalled();
    });

    it('addGame() should return NOT_FOUND when service add the game', async () => {
        gameService.addGame.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.NOT_FOUND);
            return res;
        };
        res.json = (body) => {
            expect(body.message).toBe('Not found');
            return res;
        };

        await controller.addGame(makeCreateGameDto(), res);
    });

    it('modifyGame() should succeed if service able to modify the game', async () => {
        jest.spyOn(gridVerifier, 'validateTerrainCoverage').mockImplementation(() => ({ ok: true, coverage: 1 }));

        const updated = new Game();
        gameService.modifyGame.resolves(updated);

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.OK);
            return res;
        };
        res.json = (body) => {
            expect(body).toBe(updated);
            return res;
        };

        await controller.modifyGame('id123', makeCreateGameDto(), res);
    });

    it('modifyGame() should return NOT_FOUND when service cannot modify the game', async () => {
        gameService.modifyGame.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.NOT_FOUND);
            return res;
        };
        res.json = (body) => {
            expect(body.message).toBe('Not found');
            return res;
        };

        await controller.modifyGame('id123', makeCreateGameDto(), res);
    });

    it('deleteGame() should succeed if service able to delete the game', async () => {
        gameService.deleteGame.resolves();

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.OK);
            return res;
        };
        res.send = () => res;

        await controller.deleteGame('id123', res);
    });

    it('deleteGame() should return NOT_FOUND when service cannot delete the game', async () => {
        gameService.deleteGame.rejects(new HttpException('Not found', HttpStatus.NOT_FOUND));

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toEqual(HttpStatus.NOT_FOUND);
            return res;
        };
        res.json = (body) => {
            expect(body.message).toBe('Not found');
            return res;
        };

        await controller.deleteGame('', res);
    });

    it('allGames() should return all games name', async () => {
        const fakeGames: Game[] = [new Game(), new Game()];
        gameService.getAllGames.resolves(fakeGames);

        const res = {} as Response;
        res.status = (code) => {
            expect(code).toBe(HttpStatus.OK); return res;
        };
        res.json = (games) => {
            expect(games).toEqual(fakeGames); return res;
        };

        await controller.allGames(res);
    });

    it('addGame() should return 400 when terrain coverage is insufficient', async () => {
        jest.spyOn(gridVerifier, 'validateTerrainCoverage').mockImplementation(() => ({ ok: false, coverage: 0.12 }));

        const res = {} as unknown as Response;

        res.status = (code) => {
            expect(code).toBe(HttpStatus.BAD_REQUEST);
            return res;
        };

        res.json = (body) => {
            expect(body.message).toBe('GAME_INVALID');
            return res;
        };

        await controller.addGame(makeCreateGameDto(), res);
    });

    it('addGame() should return 400 when terrain is inaccessible', async () => {
        jest.spyOn(gridVerifier, 'validateTerrainCoverage').mockImplementation(() => ({
            ok: true,
            coverage: 0.8,
        }));

        jest.spyOn(gridVerifier, 'validateTerrainAccessibility').mockImplementation(() => ({
            ok: false,
            unreachableCount: 3,
            sample: [{ row: 1, col: 2 }],
        }));

        const res = {} as unknown as Response;
        res.status = (code) => {
            expect(code).toBe(HttpStatus.BAD_REQUEST);
            return res;
        };
        res.json = (body) => {
            expect(body.message).toBe('GAME_INVALID');
            expect(body.reasons[0].code).toBe('INACCESSIBLE_TERRAIN');
            return res;
        };
        await controller.addGame(makeCreateGameDto(), res);
    });
});
