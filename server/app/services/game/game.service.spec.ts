import { GridVerifier } from '@app/controllers/game/grid.verifier';
import { Game, GAME_SCHEMA, GameDocument } from '@app/model/database/game';
import { CreateGameDto } from '@app/model/dto/game/create-game.dto';
import { UpdateGameDto } from '@app/model/dto/game/update-game.dto';
import { Logger } from '@nestjs/common';
import { getConnectionToken, getModelToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, Model, Types } from 'mongoose';
import { GameService } from './game.service';

const makeUpdateGameDto = (o: Partial<UpdateGameDto> = {}): UpdateGameDto => ({
    name: 'Updated game',
    size: 2,
    mode: 1,
    grid: [
        [0, 0],
        [0, 0],
    ],
    isDeleted: false,
    ...o,
});

interface GameServiceInternals {
    start: () => Promise<void>;
    populateDB: () => Promise<void>;
}

const getGameServiceInternals = (service: GameService): GameServiceInternals => service as unknown as GameServiceInternals;

describe('GameService', () => {
    let service: GameService;
    let gameModel: Model<GameDocument>;

    beforeEach(async () => {
        gameModel = {
            countDocuments: jest.fn(),
            insertMany: jest.fn(),
            create: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
            deleteOne: jest.fn(),
            update: jest.fn(),
            updateOne: jest.fn(),
        } as unknown as Model<GameDocument>;

        const module = await Test.createTestingModule({
            providers: [
                GameService,
                Logger,
                { provide: getModelToken(Game.name), useValue: gameModel },
                { provide: GridVerifier, useValue: { verify: () => [] } },
            ],
        }).compile();

        service = module.get<GameService>(GameService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('database should be populated when there is no data', async () => {
        jest.spyOn(gameModel, 'countDocuments').mockResolvedValue(0);
        const gameServiceInternals = getGameServiceInternals(service);
        const spyPopulateDB = jest.spyOn(gameServiceInternals, 'populateDB');
        await gameServiceInternals.start();
        expect(spyPopulateDB).toHaveBeenCalled();
    });

    it('database should not be populated when there is some data', async () => {
        jest.spyOn(gameModel, 'countDocuments').mockResolvedValue(1);
        const gameServiceInternals = getGameServiceInternals(service);
        const spyPopulateDB = jest.spyOn(gameServiceInternals, 'populateDB');
        await gameServiceInternals.start();
        expect(spyPopulateDB).not.toHaveBeenCalled();
    });
});

describe('GameServiceEndToEnd', () => {
    let service: GameService;
    let gameModel: Model<GameDocument>;
    let mongoServer: MongoMemoryServer;
    let connection: Connection;

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create();

        const module = await Test.createTestingModule({
            imports: [
                MongooseModule.forRootAsync({
                    useFactory: () => ({
                        uri: mongoServer.getUri(),
                    }),
                }),
                MongooseModule.forFeature([{ name: Game.name, schema: GAME_SCHEMA }]),
            ],
            providers: [
                GameService,
                Logger,
                { provide: GridVerifier, useValue: { verify: () => [] } },
            ],

        }).compile();

        service = module.get<GameService>(GameService);
        gameModel = module.get<Model<GameDocument>>(getModelToken(Game.name));
        connection = module.get(getConnectionToken());
    });

    afterEach(async () => {
        jest.restoreAllMocks();
        await gameModel.deleteMany({});
    });

    afterAll(async () => {
        await connection.close();
        await mongoServer.stop({ doCleanup: true });
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
        expect(gameModel).toBeDefined();
    });

    it('start() should populate the database when there is no data', async () => {
        const gameServiceInternals = getGameServiceInternals(service);
        const spyPopulateDB = jest.spyOn(gameServiceInternals, 'populateDB');
        await gameModel.deleteMany({});
        await gameServiceInternals.start();
        expect(spyPopulateDB).toHaveBeenCalled();
    });

    it('populateDB() should add 5 new games', async () => {
        const gameServiceInternals = getGameServiceInternals(service);
        const eltCountsBefore = await gameModel.countDocuments();
        await gameServiceInternals.populateDB();
        const eltCountsAfter = await gameModel.countDocuments();
        expect(eltCountsAfter).toBeGreaterThan(eltCountsBefore);
    });

    it('getAllGames() return all games in database', async () => {
        const game = getFakeGame();
        await gameModel.create(game);
        expect((await service.getAllGames()).length).toBeGreaterThan(0);
    });

    it('getGame() return game with the specified subject code', async () => {
        const created = await gameModel.create(getFakeGame());
        const found = await service.getGame(created._id.toString());
        expect(found).toEqual(expect.objectContaining({
            _id: created._id,
            name: created.name,
            description: created.description,
        }));
    });

    it('modifyGame() should modify the game', async () => {
        const created = await gameModel.create(getFakeGame());

        await service.modifyGame(created._id.toString(), makeUpdateGameDto({ name: 'Modified Name' }));
        const gameFromDB = await gameModel.findById(created._id);
        expect(gameFromDB.name).toEqual('Modified Name');
    });

    it('modifyGame() should always hide the saved game', async () => {
        const created = await gameModel.create({ ...getFakeGame(), isHidden: false });

        await service.modifyGame(created._id.toString(), makeUpdateGameDto({ name: 'Modified Name' }));
        const gameFromDB = await gameModel.findById(created._id);

        expect(gameFromDB?.isHidden).toBe(true);
    });

    it('modifyGame() should fail if game does not exist', async () => {
        const fakeId = '000000000000000000000000';
        await expect(service.modifyGame(fakeId, makeUpdateGameDto({ name: 'X' }))).rejects.toMatchObject({ status: 404 });
    });

    it('modifyGame() should fail if mongo query failed', async () => {
        const created = await gameModel.create(getFakeGame());
        jest.spyOn(gameModel, 'findByIdAndUpdate').mockRejectedValueOnce(new Error('boom') as unknown);
        await expect(service.modifyGame(created._id.toString(), makeUpdateGameDto({ name: 'X' }))).rejects.toBeTruthy();
    });

    it('modifyGame() should recreate a deleted game as a new document', async () => {
        const created = await gameModel.create(getFakeGame());
        await service.deleteGame(created._id.toString());

        const recreated = await service.modifyGame(created._id.toString(), makeUpdateGameDto({ name: 'Recreated Name' }));
        const deletedVersion = await gameModel.findById(created._id);

        expect(recreated._id?.toString()).not.toBe(created._id.toString());
        expect(recreated.name).toBe('Recreated Name');
        expect(deletedVersion?.deletedAt).toBeDefined();
    });

    it('deleteGame() should soft delete the game', async () => {
        const created = await gameModel.create(getFakeGame());

        await service.deleteGame(created._id);

        const all = await service.getAllGames();
        expect(all.length).toEqual(0);

        const raw = await gameModel.findById(created._id);
        expect(raw?.deletedAt).toBeDefined();
    });

    it('deleteGame() should fail if the game does not exist', async () => {
        const fakeId = new Types.ObjectId().toString();
        await expect(service.deleteGame(fakeId)).rejects.toMatchObject({ status: 404 });
    });

    it('deleteGame() should fail if mongo query failed', async () => {
        const created = await gameModel.create(getFakeGame());
        jest.spyOn(gameModel, 'findByIdAndUpdate').mockRejectedValueOnce(new Error('boom') as unknown);
        await expect(service.deleteGame(created._id.toString())).rejects.toBeTruthy();
    });

    it('deleteGame() should throw ConflictException if already deleted', async () => {
        const created = await gameModel.create(getFakeGame());
        await service.deleteGame(created._id.toString());
        await expect(service.deleteGame(created._id.toString())).rejects.toMatchObject({ status: 409 });
    });

    it('delete() should throw ConflixtException if already deleted', async () => {
        await expect(service.deleteGame('000000000000000000000000')).rejects.toMatchObject({ status: 404 });
    });

    it('addGame() should add the game to the DB', async () => {
        const dto = getFakeCreatedGameDto();
        await service.addGame(dto);
        expect(await gameModel.countDocuments()).toEqual(1);
    });

    it('addGame() should force the created game to be hidden', async () => {
        const dto = { ...getFakeCreatedGameDto(), isHidden: false };

        await service.addGame(dto);
        const created = await gameModel.findOne({ name: dto.name });

        expect(created?.isHidden).toBe(true);
    });

    it('addGame() should fail if mongo query failed', async () => {
        jest.spyOn(gameModel, 'create').mockImplementation(async () => {
            throw new Error('boom');
        });
        const dto = getFakeCreatedGameDto();
        await expect(service.addGame(dto)).rejects.toBeTruthy();
    });

    it('addGame() should fail if the game is not a valid', async () => {
        const dto = getFakeCreatedGameDto();
        await expect(service.addGame({ ...dto, name: '' })).rejects.toBeTruthy();
        await expect(service.addGame({ ...dto, description: '' })).rejects.toBeTruthy();
    });
});

const THIRTY_SIX = 36;

const getFakeGame = (): Omit<Game, '_id'> => ({
    name: getRandomString(),
    description: getRandomString(),
    size: 10,
    mode: 1,
    grid: [[1, 1], [1, 1]],
    listIndex: 0,
    isHidden: true,
    isDeleted: false,
    objects: {
        spawn: [{ row: 0, col: 0 }, { row: 1, col: 1 }],
        attackSanctuaries: [],
        healthSanctuaries: [],
    },
    lastModified: new Date(),
    previewImage: '',
});


const getFakeCreatedGameDto = (): CreateGameDto => ({
    name: `game-${Math.random().toString(THIRTY_SIX).slice(2)}`,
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
});


const getRandomString = (): string => (Math.random() + 1).toString(THIRTY_SIX).substring(2);
