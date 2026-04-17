import { SelectedAvatarDto } from '@app/model/dto/joinable-game/selected-avatar.dto';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { LobbyService } from '@app/services/lobby/lobby.service';
import { ConflictException, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

describe('JoinableGameService', () => {
    let service: JoinableGameService;
    let model: {
        findOne: jest.Mock;
        find: jest.Mock;
        create: jest.Mock;
        updateOne: jest.Mock;
        findOneAndUpdate: jest.Mock;
        findByIdAndUpdate: jest.Mock;
        updateMany: jest.Mock;
        exists: jest.Mock;
    };
    let lobbyService: { getLobby: jest.Mock };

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
        model = {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            updateOne: jest.fn(),
            findOneAndUpdate: jest.fn(),
            findByIdAndUpdate: jest.fn(),
            updateMany: jest.fn(),
            exists: jest.fn(),
        };

        lobbyService = { getLobby: jest.fn() };

        const module = await Test.createTestingModule({
            providers: [
                JoinableGameService,
                { provide: getModelToken('JoinableGame'), useValue: model },
                { provide: Logger, useValue: { error: jest.fn() } },
                { provide: LobbyService, useValue: lobbyService },
            ],
        }).compile();

        service = module.get(JoinableGameService);
    });

    it('getJoinableGame to return lobby state', async () => {
        model.findOne.mockResolvedValue(makeJoinableGame({ toObject: () => makeJoinableGame() }));
        lobbyService.getLobby.mockReturnValue({ players: [{}, {}], locked: true });

        const result = await service.getJoinableGame('id-1');

        expect(result.currentPlayers).toBe(2);
        expect(result.locked).toBe(true);
    });

    it('getJoinableGame includes avatars already used by virtual players', async () => {
        model.findOne.mockResolvedValue(makeJoinableGame({ toObject: () => makeJoinableGame() }));
        lobbyService.getLobby.mockReturnValue({
            players: [
                { socketId: 'socket-1', userId: 'user-1', name: 'Alice', avatar: 'assets/avatars/Ares.png' },
                {
                    socketId: 'virtual-1',
                    userId: 'jv-1',
                    name: 'JV-1',
                    avatar: 'assets/avatars/Zeus.png',
                    virtualProfile: 'aggressive',
                },
            ],
            locked: false,
        });

        const result = await service.getJoinableGame('id-1');

        expect(result.selectedAvatars).toContainEqual({ socketId: 'virtual-1', avatar: 'assets/avatars/Zeus.png' });
    });

    it('getJoinableGame throws NotFoundException if game is missing', async () => {
        model.findOne.mockResolvedValue(null);

        await expect(service.getJoinableGame('missing')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('getJoinableGameAvailability manages when closed and locked', async () => {
        const joinableGame = makeJoinableGame({ playerSocketIds: ['a', 'b'] });
        jest.spyOn(service, 'getJoinableGame').mockResolvedValue(joinableGame as never);

        lobbyService.getLobby.mockReturnValue(undefined);
        await expect(service.getJoinableGameAvailability('id-1')).resolves.toMatchObject({ available: false, reason: 'closed' });

        lobbyService.getLobby.mockReturnValue({ players: [], locked: true });
        await expect(service.getJoinableGameAvailability('id-1')).resolves.toMatchObject({ available: false, reason: 'locked' });
    });

    it('getJoinableGameAvailability manages when full or available', async () => {
        const joinableGame = makeJoinableGame({ playerSocketIds: ['a', 'b'] });
        jest.spyOn(service, 'getJoinableGame').mockResolvedValue(joinableGame as never);
        lobbyService.getLobby.mockReturnValue({ players: [], locked: false });

        await expect(service.getJoinableGameAvailability('id-1')).resolves.toMatchObject({ available: false, reason: 'full' });

        const reservedGame = makeJoinableGame({ playerSocketIds: ['a', 'b'], characterCreationSocketIds: ['socket-1'] });
        (service.getJoinableGame as jest.Mock).mockResolvedValue(reservedGame as never);
        await expect(service.getJoinableGameAvailability('id-1', 'socket-1')).resolves.toMatchObject({ available: true });

        const openGame = makeJoinableGame({ playerSocketIds: ['a'] });
        (service.getJoinableGame as jest.Mock).mockResolvedValue(openGame as never);
        await expect(service.getJoinableGameAvailability('id-1')).resolves.toMatchObject({ available: true });
    });

    it('getAllJoinableGames filters empty and full and deletes empty games', async () => {
        const emptyGame = makeJoinableGame({ _id: 'empty', roomId: 'room-empty', playerSocketIds: [], characterCreationSocketIds: [] });
        const activeGame = makeJoinableGame({ _id: 'active', roomId: 'room-active', playerSocketIds: ['a'] });
        const fullGame = makeJoinableGame({ _id: 'full', roomId: 'room-full', playerSocketIds: ['a', 'b'] });
        model.find.mockResolvedValue([emptyGame, activeGame, fullGame]);
        lobbyService.getLobby.mockImplementation((roomId: string) => {
            if (roomId === emptyGame.roomId) return { players: [], locked: false };
            if (roomId === activeGame.roomId) return { players: [{}], locked: false };
            if (roomId === fullGame.roomId) return { players: [{}, {}], locked: false };
            return undefined;
        });

        const results = await service.getAllJoinableGames();

        expect(results).toEqual([{ ...activeGame, currentPlayers: 1, locked: false }]);
        expect(model.updateMany).toHaveBeenCalled();

        model.find.mockResolvedValue([activeGame]);
        lobbyService.getLobby.mockReturnValue({ players: [{}], locked: false });
        await service.getAllJoinableGames();
    });

    it('addJoinableGame creates game and manages errors', async () => {
        const created = makeJoinableGame({ roomId: 'room-x' });
        model.create.mockResolvedValue(created);
        expect(await service.addJoinableGame({ game: baseGame } as never)).toBe(created);

        model.create.mockRejectedValue(new Error('fail'));
        await expect(service.addJoinableGame({ game: baseGame } as never))
            .rejects.toBeInstanceOf(InternalServerErrorException);
    });

    it('joinJoinableGame updates the game and handles if game isnt found', async () => {
        const updated = makeJoinableGame();
        model.findOne.mockResolvedValue(makeJoinableGame({ toObject: () => makeJoinableGame() }));
        model.updateOne.mockResolvedValue(undefined);
        model.findOneAndUpdate.mockResolvedValue(updated);
        await expect(service.joinJoinableGame('id-1', 'socket-1', 'a.png')).resolves.toMatchObject(updated);

        model.findOne.mockResolvedValue(makeJoinableGame({
            toObject: () => makeJoinableGame({ reservedAvatars: [{ socketId: 'socket-2', avatar: 'a.png' }] }),
            reservedAvatars: [{ socketId: 'socket-2', avatar: 'a.png' }],
        }));
        await expect(service.joinJoinableGame('id-1', 'socket-1', 'a.png'))
            .rejects.toBeInstanceOf(ConflictException);

        model.findOne.mockResolvedValue(makeJoinableGame({ toObject: () => makeJoinableGame() }));
        model.findOneAndUpdate.mockResolvedValue(null);
        await expect(service.joinJoinableGame('id-1', 'socket-1', 'a.png'))
            .rejects.toBeInstanceOf(NotFoundException);
    });

    it('joinJoinableGame rejects an avatar already used by a virtual player', async () => {
        model.findOne.mockResolvedValue(makeJoinableGame({ toObject: () => makeJoinableGame() }));
        lobbyService.getLobby.mockReturnValue({
            players: [
                {
                    socketId: 'virtual-1',
                    userId: 'jv-1',
                    name: 'JV-1',
                    avatar: 'assets/avatars/Zeus.png',
                    virtualProfile: 'aggressive',
                },
            ],
            locked: false,
        });

        await expect(service.joinJoinableGame('id-1', 'socket-1', 'assets/avatars/Zeus.png'))
            .rejects.toThrow('Le personnage a deja ete selectionne.');
    });

    it('reserveAvatar prevents duplicates from happening ', async () => {
        jest.spyOn(service, 'getJoinableGame').mockResolvedValue(makeJoinableGame({
            selectedAvatars: [{ socketId: 's1', avatar: 'a.png' }],
            reservedAvatars: [],
        }) as never);
        await expect(service.reserveAvatar('id-1', 's2', 'a.png'))
            .rejects.toBeInstanceOf(ConflictException);

        (service.getJoinableGame as jest.Mock).mockResolvedValue(makeJoinableGame({
            selectedAvatars: [],
            reservedAvatars: [{ socketId: 's1', avatar: 'a.png' }],
        }) as never);
        await expect(service.reserveAvatar('id-1', 's2', 'a.png'))
            .rejects.toBeInstanceOf(ConflictException);
    });

    it('reserveAvatar, updateSelectedAvatars and unreserveAvatar functions update avatars', async () => {
        jest.spyOn(service, 'getJoinableGame').mockResolvedValue(makeJoinableGame({
            selectedAvatars: [],
            reservedAvatars: [{ socketId: 's2', avatar: 'old.png' }],
        }) as never);
        const reservedUpdated = makeJoinableGame({ reservedAvatars: [{ socketId: 's2', avatar: 'a.png' }] });
        model.findOneAndUpdate.mockResolvedValue(reservedUpdated);
        await expect(service.reserveAvatar('id-1', 's2', 'a.png')).resolves.toMatchObject(reservedUpdated);

        model.updateOne.mockResolvedValue(undefined);

        model.findOneAndUpdate.mockResolvedValue({ selectedAvatars: [{ socketId: 's1', avatar: 'b.png' }] });
        expect(await service.updateSelectedAvatars('id-1', 'b.png', 'a.png', 's1'))
            .toEqual([{ socketId: 's1', avatar: 'b.png' }]);

        model.findOneAndUpdate.mockResolvedValue(makeJoinableGame({ reservedAvatars: [] }));
        expect(await service.unreserveAvatar('id-1', 'socket-1', 'a.png')).toBeDefined();

        model.findOneAndUpdate.mockResolvedValue(null);
        await expect(service.updateSelectedAvatars('id-1', 'a.png'))
            .rejects.toBeInstanceOf(NotFoundException);

        await expect(service.unreserveAvatar('id-1', 'socket-1', 'a.png'))
            .rejects.toBeInstanceOf(NotFoundException);
    });

    it('joinCharacterCreation and leaveJoinableGame manage if game is not found', async () => {
        const updated = makeJoinableGame({ characterCreationSocketIds: ['socket-1'] });

        model.findOneAndUpdate.mockResolvedValue(updated);
        await expect(service.joinCharacterCreation('id-1', 'socket-1')).resolves.toMatchObject(updated);

        model.findOneAndUpdate.mockResolvedValue(null);
        await expect(service.joinCharacterCreation('id-1', 'socket-1'))
            .rejects.toBeInstanceOf(NotFoundException);

        const leaveUpdated = makeJoinableGame({ _id: 'id-1', playerSocketIds: [], characterCreationSocketIds: [] });
        model.findOneAndUpdate.mockResolvedValue(leaveUpdated);

        await service.leaveJoinableGame('id-1', 'socket-1');
        expect(model.updateMany).toHaveBeenCalled();

        model.findOneAndUpdate.mockResolvedValue(null);
        await expect(service.leaveJoinableGame('id-1', 'socket-1'))
            .rejects.toBeInstanceOf(NotFoundException);

    });

    it('removeSocketSelections and deleteJoinableGame clenup', async () => {
        model.find.mockResolvedValue([]);
        expect(await service.removeSocketSelections('socket-1')).toEqual([]);

        const game = makeJoinableGame({ _id: 'id-1', playerSocketIds: ['socket-1'] });
        const leaveUpdated = makeJoinableGame({ _id: 'id-1', playerSocketIds: [], characterCreationSocketIds: [] });
        model.find.mockResolvedValue([game]);
        model.findOneAndUpdate.mockResolvedValue(leaveUpdated);

        const cleaned = await service.removeSocketSelections('socket-1');
        expect(cleaned).toEqual([expect.objectContaining(leaveUpdated)]);

        model.findByIdAndUpdate.mockResolvedValue(null);
        model.exists.mockResolvedValue(false);
        await expect(service.deleteJoinableGame('id-1')).rejects.toBeInstanceOf(NotFoundException);

        model.exists.mockResolvedValue(true);
        await expect(service.deleteJoinableGame('id-1')).rejects.toBeInstanceOf(ConflictException);
        model.findByIdAndUpdate.mockResolvedValue({ isDeleted: true, save: jest.fn() });
        await expect(service.deleteJoinableGame('id-1')).rejects.toBeInstanceOf(ConflictException);
    });

    it('SelectedAvatarDto validates fields', async () => {
        const valid = plainToInstance(SelectedAvatarDto, { selectedAvatar: 'avatar.png' });
        const invalid = plainToInstance(SelectedAvatarDto, {});
        const invalidPrev = plainToInstance(SelectedAvatarDto, { selectedAvatar: 'avatar.png', previousAvatar: 5 });

        expect((await validate(valid)).length).toBe(0);
        expect((await validate(invalid)).length).toBeGreaterThan(0);
        expect((await validate(invalidPrev)).length).toBeGreaterThan(0);
    });
});
