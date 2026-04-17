import { Character } from '@app/model/database/character';
import { CharacterService } from '@app/services/character/character.service';
import { HttpException, HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Response } from 'express';
import { CharacterController } from './character.controller';

describe('CharacterController', () => {
    let controller: CharacterController;
    let characterService: jest.Mocked<CharacterService>;

    const makeRes = () => {
        const res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
            send: jest.fn().mockReturnThis(),
        } as unknown as Response;

        return res;
    };

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            controllers: [CharacterController],
            providers: [
                {
                    provide: CharacterService,
                    useValue: {
                        getAllCharacters: jest.fn(),
                        getCharacter: jest.fn(),
                        addCharacter: jest.fn(),
                        deleteCharacter: jest.fn(),
                    },
                },
            ],
        }).compile();

        controller = module.get(CharacterController);

        characterService = module.get(CharacterService) as jest.Mocked<CharacterService>;
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    it('allGames should return characters', async () => {
        const res = makeRes();
        const data = [new Character()];
        characterService.getAllCharacters.mockResolvedValue(data);

        await controller.allGames(res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith(data);
    });

    it('allGames should manage errors', async () => {
        const res = makeRes();
        characterService.getAllCharacters.mockRejectedValue(new HttpException('fail', HttpStatus.BAD_REQUEST));

        await controller.allGames(res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
        expect(res.send).toHaveBeenCalled();
    });

    it('subjectCode should return character', async () => {
        const res = makeRes();
        const character = new Character();
        characterService.getCharacter.mockResolvedValue(character);

        await controller.subjectCode('id-1', res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
        expect(res.json).toHaveBeenCalledWith(character);
    });

    it('addCharacter should create character', async () => {
        const res = makeRes();
        const created = new Character();
        characterService.addCharacter.mockResolvedValue(created);

        await controller.addCharacter({ name: 'test' } as never, res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.CREATED);
        expect(res.json).toHaveBeenCalledWith(created);
    });

    it('deleteCharacter should return ok', async () => {
        const res = makeRes();
        characterService.deleteCharacter.mockResolvedValue();

        await controller.deleteCharacter('id-1', res);

        expect(res.status).toHaveBeenCalledWith(HttpStatus.NO_CONTENT);
        expect(res.send).toHaveBeenCalled();

    });
});
