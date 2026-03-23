import { Character, CharacterDocument } from '@app/model/database/character';
import { CreateCharacterDto } from '@app/model/dto/character/create-character.dto';
import { formatError } from '@app/utils/utils';
import { ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

@Injectable()
export class CharacterService {
    constructor(
        @InjectModel(Character.name) public characterModel: Model<CharacterDocument>,
        private readonly logger: Logger,
    ) {}

    async getCharacter(id: string): Promise<Character> {
        const character = await this.characterModel.findOne({ _id: id, deletedAt: { $exists: false } });
        if (!character) throw new NotFoundException('Character not found');
        return character;
    }

    async getAllCharacters(): Promise<Character[]> {
        return this.characterModel.find({ deletedAt: { $exists: false } });
    }

    async addCharacter(character: CreateCharacterDto): Promise<Character> {
        try {
            const created = await this.characterModel.create({
                ...character,
            });
            return created;
        } catch (error: unknown) {
            this.logger.error(`Failed to insert character: ${formatError(error)}`);
            throw new InternalServerErrorException(`Failed to insert character: ${formatError(error)}`);
        }
    }

    async deleteCharacter(id: string): Promise<void> {
        try {
            const updated = await this.characterModel.findByIdAndUpdate(
                { _id: id, deletedAt: { $exists: false } },
                { deletedAt: new Date() },
                { new: true },
            );

            if (!updated) {
                const exists = await this.characterModel.exists({ _id: id });
                if (exists) throw new ConflictException('Character already deleted');
                throw new NotFoundException('Could not find character');
            }

            if (updated.isDeleted) throw new ConflictException('Character already deleted');

            updated.isDeleted = true;
            await updated.save();
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to delete character: ${formatError(error)}`);
        }
    }
}
