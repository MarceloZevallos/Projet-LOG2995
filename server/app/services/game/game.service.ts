import { DUPLICATE_KEY, SAMPLE_GAME_LIST_INDEX } from '@app/constants/game.constants';
import { GridVerifier } from '@app/controllers/game/grid.verifier';
import { Game, GameDocument } from '@app/model/database/game';
import { CreateGameDto, GameObjectsDto } from '@app/model/dto/game/create-game.dto';
import { UpdateGameDto } from '@app/model/dto/game/update-game.dto';
import { formatError } from '@app/utils/utils';
import { GameObjects } from '@common/game';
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

interface InvalidReason {
    code: string;
    detail?: string;
}
type GameObjectsPayload = Partial<GameObjectsDto> | Partial<GameObjects>;
type GameValidationPayload = Omit<Partial<CreateGameDto>, 'objects'> & { objects?: GameObjectsPayload };
const GAME_NAME_ALREADY_EXISTS = 'GAME_NAME_ALREADY_EXISTS';
const GAME_NOT_FOUND = 'GAME_NOT_FOUND';
const CLASSIC_MODE_ID = 1;
const CTF_MODE_ID = 2;
const TILE_BASE_ID = 0;
const TILE_WATER_ID = 1;
const TILE_ICE_ID = 2;
const TERRAIN_TILE_IDS = new Set<number>([TILE_BASE_ID, TILE_WATER_ID, TILE_ICE_ID]);

function hasMongoErrorCode(e: unknown): e is { code: number } {
    if (typeof e !== 'object' || e === null) return false;
    const errorObject = e as Record<string, unknown>;
    return typeof errorObject.code === 'number';
}

@Injectable()
export class GameService implements OnModuleInit {
    constructor(
        @InjectModel(Game.name) private readonly gameModel: Model<GameDocument>,
        private readonly logger: Logger,
        private readonly gridVerifier: GridVerifier,
    ) {}

    async onModuleInit(): Promise<void> {
        await this.start();
    }

    private async start(): Promise<void> {
        if ((await this.gameModel.countDocuments()) === 0) {
            await this.populateDB();
        }
    }

    private async populateDB(): Promise<void> {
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
                    flag: [],
                    attackSanctuaries: [],
                    healthSanctuaries: [],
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
        if (!game) throw new NotFoundException({ message: GAME_NOT_FOUND });
        return game;
    }

    async addGame(game: CreateGameDto): Promise<Game> {
        const listIndex = await this.nextListIndex();

        const reasons = this.validateGame(game);

        if (reasons.length > 0) {
            throw new BadRequestException({ message: 'GAME_INVALID', reasons });
        }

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
                throw new ConflictException({ message: GAME_NAME_ALREADY_EXISTS });
            }
            throw new InternalServerErrorException(`Echec de creation du jeu : ${formatError(error)}`);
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
                if (exists) throw new ConflictException('Le jeu a deja ete supprime.');
                throw new NotFoundException('Impossible de trouver le jeu.');
            }
            if (updated.isDeleted) throw new ConflictException('Le jeu a deja ete supprime.');

            updated.isDeleted = true;
            await updated.save();
        } catch (error) {
            if (error instanceof HttpException) throw error;
            throw new InternalServerErrorException(`Echec de suppression du jeu : ${formatError(error)}`);
        }
    }

    async modifyGame(id: string, dto: UpdateGameDto): Promise<Game> {
        const existing = await this.gameModel.findOne({ _id: id, deletedAt: { $exists: false } });
        if (existing) {
            const listIndex = existing.listIndex;
            const mergedGame = {
                ...existing.toObject(),
                ...dto,
                isHidden: true,
                listIndex,
                lastModified: new Date(),
            };
            const validationReasons = this.validateGame(mergedGame);
            if (validationReasons.length > 0) {
                throw new BadRequestException({ message: 'GAME_INVALID', reasons: validationReasons });
            }

            try {
                const update = await this.gameModel.findByIdAndUpdate(
                    id,
                    { ...dto, isHidden: true, listIndex, lastModified: mergedGame.lastModified },
                    { new: true, runValidators: true },
                );
                if (!update) throw new NotFoundException({ message: GAME_NOT_FOUND });
                return update as Game;
            } catch (error: unknown) {
                if (error instanceof HttpException) throw error;
                if (hasMongoErrorCode(error) && error.code === DUPLICATE_KEY) {
                    throw new ConflictException({ message: GAME_NAME_ALREADY_EXISTS });
                }
                throw new InternalServerErrorException(`Echec de mise a jour du jeu : ${formatError(error)}`);
            }
        }

        const deleted = await this.gameModel.findOne({ _id: id, deletedAt: { $exists: true } });
        if (!deleted) throw new NotFoundException({ message: GAME_NOT_FOUND });

        const base = deleted.toObject();
        delete base._id;
        delete base.deletedAt;
        delete base.isDeleted;
        delete base.__v;

        const recreatedGame = {
            ...base,
            ...dto,
            isHidden: true,
            listIndex: await this.nextListIndex(),
            lastModified: new Date(),
        };

        const recreationReasons = this.validateGame(recreatedGame);
        if (recreationReasons.length > 0) {
            throw new BadRequestException({ message: 'GAME_INVALID', reasons: recreationReasons });
        }
        try {
            return await this.gameModel.create(recreatedGame);
        } catch (error: unknown) {
            if (hasMongoErrorCode(error) && error.code === DUPLICATE_KEY) {
                throw new ConflictException({ message: GAME_NAME_ALREADY_EXISTS });
            }
            throw new InternalServerErrorException(`Echec de recreation du jeu supprime : ${formatError(error)}`);
        }
    }

    private validateGame(gamePayload: GameValidationPayload): InvalidReason[] {
        const reasons: InvalidReason[] = [];

        if (!gamePayload.name?.trim()) reasons.push({ code: 'name_required' });
        if (!gamePayload.description?.trim()) reasons.push({ code: 'description_required' });
        if (!gamePayload.size || gamePayload.size <= 0) reasons.push({ code: 'size_invalid', detail: `size=${gamePayload.size}` });
        if (!this.isValidMode(gamePayload.mode)) reasons.push({ code: 'mode_invalid', detail: `mode=${gamePayload.mode}` });

        if (!Array.isArray(gamePayload.grid) || gamePayload.grid.length === 0 || !Array.isArray(gamePayload.grid[0])) {
            reasons.push({ code: 'grid_invalid', detail: 'grid missing or not 20' });
            return reasons;
        }

        const objects = this.normalizeObjects(gamePayload.objects);
        reasons.push(...this.gridVerifier.verify(gamePayload.grid, objects));
        reasons.push(...this.validateFlagConfiguration(gamePayload.grid, gamePayload.mode, objects.flag));
        return reasons;
    }

    private normalizeObjects(objects?: GameObjectsPayload): Required<GameObjects> {
        return {
            spawn: Array.isArray(objects?.spawn) ? objects.spawn : [],
            flag: Array.isArray(objects?.flag) ? objects.flag : [],
            attackSanctuaries: Array.isArray(objects?.attackSanctuaries) ? objects.attackSanctuaries : [],
            healthSanctuaries: Array.isArray(objects?.healthSanctuaries) ? objects.healthSanctuaries : [],
        };
    }

    async setVisibility(id: string, isHidden: boolean): Promise<Game> {
        const updated = await this.gameModel.findByIdAndUpdate(id, { isHidden, lastModified: new Date() }, { new: true });

        if (!updated) throw new NotFoundException({ message: GAME_NOT_FOUND });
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

    private isValidMode(mode: number | undefined): boolean {
        return mode === CLASSIC_MODE_ID || mode === CTF_MODE_ID;
    }

    private validateFlagConfiguration(
        grid: number[][],
        mode: number | undefined,
        flags: { row: number; col: number }[] | undefined,
    ): InvalidReason[] {
        const reasons: InvalidReason[] = [];
        const normalizedFlags = Array.isArray(flags) ? flags : [];

        if (mode === CTF_MODE_ID) {
            if (normalizedFlags.length !== 1) {
                reasons.push({ code: 'flag_count', detail: `got=${normalizedFlags.length}, expected=1` });
            }
        } else if (normalizedFlags.length > 0) {
            reasons.push({ code: 'flag_not_allowed', detail: `got=${normalizedFlags.length}` });
        }

        const gridSize = grid.length;
        for (const flag of normalizedFlags) {
            const outOfBounds = flag.row < 0 || flag.col < 0 || flag.row >= gridSize || flag.col >= gridSize;
            if (outOfBounds) {
                reasons.push({ code: 'flag_out_of_bounds', detail: `row=${flag.row}, col=${flag.col}` });
                continue;
            }

            const tileType = grid[flag.col]?.[flag.row];
            if (typeof tileType !== 'number' || !TERRAIN_TILE_IDS.has(tileType)) {
                reasons.push({ code: 'flag_on_wall', detail: `row=${flag.row}, col=${flag.col}` });
            }
        }

        return reasons;
    }
}
