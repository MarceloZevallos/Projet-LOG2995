import { GridVerifier } from '@app/controllers/game/grid.verifier';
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
    OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

type InvalidReason = { code: string; detail?: string };
const DUPLICATE_KEY = 11000;
const SAMPLE_GAME_LIST_INDEX = 999;

function hasMongoErrorCode(e: unknown): e is { code: number } {
    if (typeof e !== 'object' || e === null) return false;
    const obj = e as Record<string, unknown>;
    return typeof obj.code === 'number';
}

function formatError(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === 'string') return error;
    if (typeof error === 'object' && error !== null && 'message' in error) {
        const message = (error as { message?: unknown }).message;
        if (typeof message === 'string') return message;
    }
    try {
        return JSON.stringify(error);
    } catch {
        return 'Unknown error';
    }
}

@Injectable()
export class GameService implements OnModuleInit {
    constructor(
        @InjectModel(Game.name) public gameModel: Model<GameDocument>,
        private readonly logger: Logger,
        private readonly gridVerifier: GridVerifier,
    ) {}

    async onModuleInit(): Promise<void> {
        await this.start();
    }

    async start(): Promise<void> {
        if ((await this.gameModel.countDocuments()) === 0) {
            await this.populateDB();
        }
    }

    async populateDB(): Promise<void> {
        const games: CreateGameDto[] = [
            {
                name: 'sample game',
                description: 'this is a sample game',
                size: 2,
                mode: 1,
                grid: [
                    [1, 1],
                    [1, 1],
                ],
                isDeleted: false,
                lastModified: new Date(),
                listIndex: SAMPLE_GAME_LIST_INDEX,
                isHidden: false,
                objects: {
                    spawn: [{ row: 0, col: 0 }, { row: 1, col: 1 }],
                },
                previewImage: '',
            },
        ];

        this.logger.log('THIS ADDS DATA TO THE DATABASE, DO NOT USE OTHERWISE');
        await this.gameModel.insertMany(games);
    }

    async getAllGames(): Promise<Game[]> {
        return this.gameModel.find({ deletedAt: { $exists: false } }).sort({ listIndex: 1 });
    }

    async getVisibleGames(): Promise<Game[]> {
        return this.gameModel.find({ deletedAt: { $exists: false }, isHidden: false }).sort({ listIndex: 1 });
    }

    async getGame(id: string): Promise<Game> {
        const game = await this.gameModel.findOne({ _id: id, deletedAt: { $exists: false } });
        if (!game) throw new NotFoundException('Game not found');
        return game;
    }

    async addGame(game: CreateGameDto): Promise<Game> {
        const listIndex = await this.nextListIndex();

        const reasons = this.validateGame(game);

        if (reasons.length > 0) {
            throw new BadRequestException({ message: 'GAME_INVALID', reasons });
        }

        // Hard delete any soft deleted games with the same name to allow reuse
        await this.gameModel.deleteMany({ name: game.name, deletedAt: { $exists: true } });

        try {
            const created = await this.gameModel.create({
                ...game,
                isHidden: true,
                listIndex,
                lastModified: new Date(),
            });

            return created;
        } catch (error: unknown) {
            if (hasMongoErrorCode(error) && error.code === DUPLICATE_KEY) {
                throw new ConflictException('Game name already exists');
            }
            throw new InternalServerErrorException(`Failed to insert game: ${formatError(error)}`);
        }
    }

    async deleteGame(id: string): Promise<void> {
        try {
            const updated = await this.gameModel.findByIdAndUpdate(
                { _id: id, deletedAt: { $exists: false } },
                { deletedAt: new Date() },
                { new: true },
            );
            if (!updated) {
                const exists = await this.gameModel.exists({ _id: id });
                if (exists) throw new ConflictException('Game already deleted');
                throw new NotFoundException('Could not find game');
            }
            if (updated.isDeleted) throw new ConflictException('Game already deleted');

            updated.isDeleted = true;
            await updated.save();
        } catch (error) {
            if (error instanceof HttpException) throw error;
            throw new InternalServerErrorException(`Failed to delete game: ${formatError(error)}`);
        }
    }

    async modifyGame(id: string, dto: UpdateGameDto): Promise<Game> {
        const existing = await this.gameModel.findOne({ _id: id, deletedAt: { $exists: false } });
        if (existing) {
            const listIndex = existing.listIndex;
            const update = await this.gameModel.findByIdAndUpdate(
                id,
                { ...dto, isHidden: true, listIndex, lastModified: new Date() },
                { new: true, runValidators: true },
            );
            if (!update) throw new NotFoundException('Game not found');
            return update as Game;
        }

        const deleted = await this.gameModel.findOne({ _id: id, deletedAt: { $exists: true } });
        if (!deleted) throw new NotFoundException('Game not found');

        const base = deleted.toObject();
        delete base._id;
        delete base.deletedAt;
        delete base.isDeleted;
        delete base.__v;

        const merged = {
            ...base,
            ...dto,
            isHidden: true,
            listIndex: await this.nextListIndex(),
            lastModified: new Date(),
        };

        const reasons = this.validateGame(merged);
        if (reasons.length > 0) throw new BadRequestException({ message: 'GAME_INVALID', reasons });
        return this.gameModel.create(merged);
    }

    async getGameName(id: string): Promise<string> {
        try {
            const res = await this.gameModel.findOne({ _id: id, deletedAt: { $exists: false } });
            if (!res) throw new NotFoundException('Game not found');
            return res.name;
        } catch (error) {
            if (error instanceof HttpException) throw error;
            throw new InternalServerErrorException(`Failed to get data: ${formatError(error)}`);
        }
    }

    async getGameByName(name: string): Promise<Game> {
        return this.gameModel.findOne({ name, deletedAt: { $exists: false } });
    }

    private validateGame(dto: Partial<CreateGameDto>): InvalidReason[] {
        const reasons: InvalidReason[] = [];

        if (!dto.name?.trim()) reasons.push({ code: 'name_required' });
        if (!dto.description?.trim()) reasons.push({ code: 'description_required' });
        if (!dto.size || dto.size <= 0) reasons.push({ code: 'size_invalid', detail: `size=${dto.size}` });

        if (!Array.isArray(dto.grid) || dto.grid.length === 0 || !Array.isArray(dto.grid[0])) {
            reasons.push({ code: 'grid_invalid', detail: 'grid missing or not 20' });
            return reasons;
        }

        const objects = dto.objects ?? { spawn: [] };
        reasons.push(...this.gridVerifier.verify(dto.grid, objects));
        return reasons;
    }

    async setVisibility(id: string, isHidden: boolean): Promise<Game> {
        const updated = await this.gameModel.findByIdAndUpdate(id, { isHidden }, { new: true });

        if (!updated) throw new NotFoundException('Game not found');
        return updated;
    }

    private async nextListIndex(): Promise<number> {
        const last = await this.gameModel
            .findOne({ deletedAt: { $exists: false } })
            .sort({ listIndex: -1 })
            .select({ listIndex: 1 })
            .lean();

        const max = typeof last?.listIndex === 'number' ? last.listIndex : -1;
        return max + 1;
    }
}
