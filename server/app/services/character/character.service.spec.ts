import { CharacterService } from '@app/services/character/character.service';
import { ConflictException, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';

describe('CharacterService', () => {
    let service: CharacterService;
    let model: {
        findOne: jest.Mock;
        find: jest.Mock;
        create: jest.Mock;
        findByIdAndUpdate: jest.Mock;
        exists: jest.Mock;
    };

    beforeEach(async () => {
        model = {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            findByIdAndUpdate: jest.fn(),
            exists: jest.fn(),
        };

        const module = await Test.createTestingModule({
            providers: [
                CharacterService,
                { provide: getModelToken('Character'), useValue: model },
                { provide: Logger, useValue: { error: jest.fn() } },
            ],
        }).compile();

        service = module.get(CharacterService);
    });

    it('getCharacter should return character', async () => {
        model.findOne.mockResolvedValue({ name: 'hero' });

        const result = await service.getCharacter('id-1');

        expect(result).toEqual({ name: 'hero' });
    });

    it('getCharacter should throw Not found exception', async () => {
        model.findOne.mockResolvedValue(null);

        await expect(service.getCharacter('id-1')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('addCharacter should throw InternalServerErrorException when insert fails', async () => {
        model.create.mockRejectedValue(new Error('fail'));

        await expect(service.addCharacter({ name: 'test' } as never))
            .rejects.toBeInstanceOf(InternalServerErrorException);
    });

    it('deleteCharacter should mark deleted and save', async () => {
        const doc = { isDeleted: false, save: jest.fn() };
        model.findByIdAndUpdate.mockResolvedValue(doc);

        await service.deleteCharacter('id-1');

        expect(doc.isDeleted).toBe(true);
        expect(doc.save).toHaveBeenCalled();
    });

    it('deleteCharacter should throw ConflictException if character already deleted', async () => {
        model.findByIdAndUpdate.mockResolvedValue(null);
        model.exists.mockResolvedValue(true);

        await expect(service.deleteCharacter('id-1')).rejects.toBeInstanceOf(ConflictException);
    });

});
