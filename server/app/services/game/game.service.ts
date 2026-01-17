import { Game, GameDocument } from '@app/model/database/game';
import { CreateGameDto } from '@app/model/dto/game/create-game.dto';
import { UpdateGameDto } from '@app/model/dto/game/update-game.dto';
import {
    BadRequestException,
    ConflictException,
    HttpException,
    Injectable,
    InternalServerErrorException,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

@Injectable()
export class GameService {
    constructor(
        @InjectModel(Game.name) public gameModel: Model<GameDocument>,
        private readonly logger: Logger,
    ) {
        this.start();
    }

    async start() {
        if ((await this.gameModel.countDocuments()) === 0) {
            await this.populateDB();
        }
    }

    async populateDB(): Promise<void> {
        const games: CreateGameDto[] = [
            {
                name: 'sample game',
                description: 'this is a sample game',
                size: 10,
                mode: 1,
                grid: [[1, 1], [1, 1]],
            },
        ];

        this.logger.log('THIS ADDS DATA TO THE DATABASE, DO NOT USE OTHERWISE');
        await this.gameModel.insertMany(games);
    }

    async getAllGames(): Promise<Game[]> {
        return await this.gameModel.find({ deletedAt: { $exists: false } });
    }

    async getGame(id: string): Promise<Game> {
        const game = await this.gameModel.findOne({ _id: id, deletedAt: { $exists: false } });
        if (!game) throw new NotFoundException('Game not found');
        return game;
    }

    async addGame(game: CreateGameDto): Promise<Game> {
        function hasMongoErrorCode(e: unknown): e is { code: number } {
            if (typeof e !== 'object' || e === null) return false;
            const obj = e as Record<string, unknown>;
            return typeof obj.code === 'number';
        }
        const errorGame = 11000;
        if (!this.validateGame(game)) throw new BadRequestException('Invalid game');

        const last = await this.gameModel
            .findOne({ deletedAt: { $exists: false } })
            .sort({ listIndex: -1 })
            .select({ listIndex: 1 })
            .lean();

        const nextIndex = (last?.listIndex ?? -1) + 1;

        try {
            return await this.gameModel.create({ ...game, listIndex: nextIndex, isHidden: true });
        } catch (error: unknown) {
            if (hasMongoErrorCode(error) && error.code === errorGame) throw new ConflictException('Game name already exists');
            throw new InternalServerErrorException(`Failed to insert game: ${error}`);
        }
    }

    async deleteGame(id: string): Promise<void> {
        try {
            const updated = await this.gameModel.findByIdAndUpdate({ _id: id, deletedAt: { $exists: false } },
                { deletedAt: new Date() },
                { new: true });
            if (!updated) {
                const exists = await this.gameModel.exists({ _id: id });
                if (exists) throw new ConflictException('Game already deleted');
                throw new NotFoundException('Could not find game');
            }
        } catch (error) {
            if (error instanceof HttpException) throw error;
            throw new InternalServerErrorException(`Failed to delete game: ${String(error)}`);
        }
    }

    async modifyGame(id: string, dto: UpdateGameDto): Promise<Game> {
        const update = await this.gameModel.findByIdAndUpdate({ _id: id, deletedAt: { $exists: false } },
            { ...dto, isHidden: false },
            { new: true },
        );
        if (!update) throw new NotFoundException('Game not found');
        return update;
    }

    async getGameName(id: string): Promise<string> {
        try {
            const res = await this.gameModel.findOne({ _id: id, deletedAt: { $exists: false } });
            if (!res) throw new NotFoundException('Game not found');
            return res.name;
        } catch (error) {
            if (error instanceof HttpException) throw error;
            throw new InternalServerErrorException(`Failed to get data: ${String(error)}`);
        }
    }

    async getGameByName(name: string): Promise<Game> {
        return await this.gameModel.findOne({ name, deletedAt: { $exists: false } });
    }
    private validateGame(dto: Partial<CreateGameDto>): boolean {
        return dto.name?.trim().length > 0 && dto.description?.trim().length > 0 && dto.size > 0;
    }

    async setVisibility(id: string, isHidden: boolean): Promise<Game> {
        const updated = await this.gameModel.findByIdAndUpdate(
            id,
            { isHidden },
            { new: true },
        );

        if (!updated) throw new NotFoundException('Game not found');
        return updated;
    }
}