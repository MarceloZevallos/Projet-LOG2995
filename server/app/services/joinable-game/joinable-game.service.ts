import { JoinableGame } from '@app/model/database/joinable-game';
import { CreateJoinableGameDto } from '@app/model/dto/joinable-game/create-joinable-game.dto';
import { Lobby, LobbyService } from '@app/services/lobby.service';
import { formatError } from '@app/utils/utils';
import { isJoinableGameFull, JoinableGameAvailability } from '@common/joinable-game';
import { ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

const STALE_JOINABLE_GAME_WITHOUT_LOBBY_MS = 15000;

@Injectable()
export class JoinableGameService {
    constructor(
        @InjectModel(JoinableGame.name) public joinableGameModel: Model<JoinableGame>,
        private readonly logger: Logger,
        private readonly lobbyService: LobbyService,
    ) {}

    private withLobbyState(joinableGame: JoinableGame, lobby?: Lobby): JoinableGame {
        const snapshot =
            typeof (joinableGame as { toObject?: () => JoinableGame }).toObject === 'function'
                ? ((joinableGame as unknown as { toObject: () => JoinableGame }).toObject())
                : { ...joinableGame };

        return {
            ...snapshot,
            currentPlayers: lobby?.players.length ?? snapshot.playerSocketIds?.length ?? 0,
            locked: lobby?.locked ?? false,
        };
    }

    private getLobbyForJoinableGame(joinableGame: JoinableGame): Lobby | undefined {
        return this.lobbyService.getLobby(joinableGame.roomId);
    }

    async getJoinableGame(id: string): Promise<JoinableGame> {
        const joinableGame = await this.joinableGameModel.findOne({ _id: id, deletedAt: { $exists: false } });
        if (!joinableGame) throw new NotFoundException('Joinable game not found');
        return this.withLobbyState(joinableGame, this.getLobbyForJoinableGame(joinableGame));
    }

    async getJoinableGameAvailability(id: string, playerSocketId?: string): Promise<JoinableGameAvailability> {
        const joinableGame = await this.getJoinableGame(id);
        const lobby = this.lobbyService.getLobby(joinableGame.roomId);

        if (!lobby) {
            return { available: false, reason: 'closed', joinableGame };
        }

        if (lobby.locked) {
            return { available: false, reason: 'locked', joinableGame: { ...joinableGame, locked: true } };
        }

        const hasReservedSlot = !!playerSocketId && (joinableGame.characterCreationSocketIds ?? []).includes(playerSocketId);
        if (isJoinableGameFull(joinableGame) && !hasReservedSlot) {
            return { available: false, reason: 'full', joinableGame };
        }

        return { available: true, joinableGame };
    }

    async getAllJoinableGames(): Promise<JoinableGame[]> {
        const joinableGames = await this.joinableGameModel.find({ deletedAt: { $exists: false } });
        const activeGames: JoinableGame[] = [];
        const emptyGameIds: string[] = [];

        for (const joinableGame of joinableGames) {
            const lobby = this.getLobbyForJoinableGame(joinableGame);
            if (!lobby) {
                if (this.shouldSoftDeleteGameWithoutLobby(joinableGame) && joinableGame._id) {
                    emptyGameIds.push(String(joinableGame._id));
                }
                continue;
            }

            const joinableGameWithState = this.withLobbyState(joinableGame, lobby);

            if (this.isJoinableGameEmpty(joinableGameWithState)) {
                if (joinableGameWithState._id) emptyGameIds.push(String(joinableGameWithState._id));
                continue;
            }
            if (!isJoinableGameFull(joinableGameWithState)) activeGames.push(joinableGameWithState);
        }

        if (emptyGameIds.length) {
            await this.softDeleteMany(emptyGameIds);
        }

        return activeGames;
    }

    async addJoinableGame(joinableGame: CreateJoinableGameDto): Promise<JoinableGame> {
        try {
            const id = new Types.ObjectId();

            return await this.joinableGameModel.create({
                _id: id,
                ...joinableGame,
                roomId: `room-${id}`,
            });
        } catch (error: unknown) {
            this.logger.error(`Failed to insert joinable game: ${formatError(error)}`);
            throw new InternalServerErrorException(`Failed to insert joinable game: ${formatError(error)}`);
        }
    }

    async transferSocketSelections(joinableGameId: string, previousSocketId: string, nextSocketId: string): Promise<JoinableGame | null> {
        if (!previousSocketId || previousSocketId === nextSocketId) {
            return null;
        }

        const joinableGame = await this.joinableGameModel.findOne({ _id: joinableGameId, deletedAt: { $exists: false } });
        if (!joinableGame) return null;

        const playerSocketIds = this.replaceSocketId(joinableGame.playerSocketIds ?? [], previousSocketId, nextSocketId);
        const characterCreationSocketIds = this.replaceSocketId(joinableGame.characterCreationSocketIds ?? [], previousSocketId, nextSocketId);
        const selectedAvatars = this.replaceAvatarSocketId(joinableGame.selectedAvatars ?? [], previousSocketId, nextSocketId);
        const reservedAvatars = this.replaceAvatarSocketId(joinableGame.reservedAvatars ?? [], previousSocketId, nextSocketId);

        return this.joinableGameModel.findOneAndUpdate(
            { _id: joinableGameId, deletedAt: { $exists: false } },
            {
                $set: {
                    playerSocketIds,
                    characterCreationSocketIds,
                    selectedAvatars,
                    reservedAvatars,
                },
            },
            { new: true },
        );
    }

    async joinJoinableGame(joinableGameId: string, playerSocketId: string, selectedAvatar: string): Promise<JoinableGame> {
        try {
            await this.joinableGameModel.updateOne(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                {
                    $pull: { selectedAvatars: { socketId: playerSocketId } },
                },
            );

            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                {
                    $pull: {
                        characterCreationSocketIds: playerSocketId,
                        reservedAvatars: { socketId: playerSocketId },
                    },
                    $addToSet: {
                        playerSocketIds: playerSocketId,
                        selectedAvatars: { socketId: playerSocketId, avatar: selectedAvatar },
                    },
                },
                { new: true },
            );

            if (!updatedJoinableGame) throw new NotFoundException('Joinable game not found');
            return updatedJoinableGame;
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to join joinable game: ${formatError(error)}`);
        }
    }

    async deleteJoinableGame(id: string): Promise<void> {
        try {
            const updated = await this.joinableGameModel.findByIdAndUpdate(
                { _id: id, deletedAt: { $exists: false } },
                { deletedAt: new Date() },
                { new: true },
            );

            if (!updated) {
                const exists = await this.joinableGameModel.exists({ _id: id });
                if (exists) throw new ConflictException('Joinable game already deleted');
                throw new NotFoundException('Could not find joinable game');
            }

            if (updated.isDeleted) throw new ConflictException('Joinable game already deleted');

            updated.isDeleted = true;
            await updated.save();
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to delete joinable game: ${formatError(error)}`);
        }
    }

    async deleteJoinableGameByRoomId(roomId: string): Promise<void> {
        const joinableGame = await this.joinableGameModel.findOne({ roomId, deletedAt: { $exists: false } });
        if (!joinableGame?._id) return;
        await this.deleteJoinableGame(String(joinableGame._id));
    }

    async updateSelectedAvatars(id: string, newAvatar: string, previousAvatar?: string,
        playerSocketId?: string): Promise<JoinableGame['selectedAvatars']> {
        try {
            if (previousAvatar && previousAvatar !== newAvatar) {
                await this.joinableGameModel.updateOne({ _id: id }, {
                    $pull: { selectedAvatars: { avatar: previousAvatar } },
                });
            }

            const payloadSocketId = playerSocketId ?? 'unknown';
            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: id },
                { $addToSet: { selectedAvatars: { socketId: payloadSocketId, avatar: newAvatar } } },
                { new: true },
            );

            if (!updatedJoinableGame) throw new NotFoundException('Joinable game not found');
            return updatedJoinableGame.selectedAvatars ?? [];
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to update selected avatars: ${formatError(error)}`);
        }
    }

    async joinCharacterCreation(joinableGameId: string, playerSocketId: string): Promise<JoinableGame> {
        try {
            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                { $addToSet: { characterCreationSocketIds: playerSocketId } },
                { new: true },
            );

            if (!updatedJoinableGame) throw new NotFoundException('Joinable game not found');
            return updatedJoinableGame;
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to add player socket ID in characterCreationSocketIds: ${formatError(error)}`);
        }
    }

    async reserveAvatar(joinableGameId: string, playerSocketId: string, selectedAvatar: string): Promise<JoinableGame> {
        try {
            const joinableGame = await this.getJoinableGame(joinableGameId);
            const rawSelections = (joinableGame.selectedAvatars ?? []) as unknown[];
            const alreadySelected = rawSelections.some((selection) => {
                if (selection && typeof selection === 'object' && 'avatar' in selection) {
                    return (selection as { avatar: string }).avatar === selectedAvatar;
                }
                return false;
            });
            if (alreadySelected) throw new ConflictException('Avatar already selected');

            const reservedAvatars = joinableGame.reservedAvatars ?? [];
            const avatarReservedByAnotherPlayer = reservedAvatars.some(
                (reservation) => reservation.avatar === selectedAvatar && reservation.socketId !== playerSocketId,
            );

            if (avatarReservedByAnotherPlayer) {
                throw new ConflictException('Avatar already reserved');
            }

            const newReservedAvatars = reservedAvatars.filter((reservation) => reservation.socketId !== playerSocketId);
            newReservedAvatars.push({ socketId: playerSocketId, avatar: selectedAvatar });

            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                { reservedAvatars: newReservedAvatars },
                { new: true },
            );

            if (!updatedJoinableGame) throw new NotFoundException('Joinable game not found');
            return updatedJoinableGame;
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to reserve avatar: ${formatError(error)}`);
        }
    }

    async unreserveAvatar(joinableGameId: string, playerSocketId: string, selectedAvatar: string): Promise<JoinableGame> {
        try {
            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                {
                    $pull: {
                        reservedAvatars: { socketId: playerSocketId, avatar: selectedAvatar },
                    },
                },
                { new: true },
            );

            if (!updatedJoinableGame) throw new NotFoundException('Joinable game not found');
            return updatedJoinableGame;
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to unreserve avatar: ${formatError(error)}`);
        }
    }

    async leaveJoinableGame(joinableGameId: string, playerSocketId: string): Promise<JoinableGame> {
        try {
            const updatedGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId },
                {
                    $pull: {
                        reservedAvatars: { socketId: playerSocketId },
                        characterCreationSocketIds: playerSocketId,
                        playerSocketIds: playerSocketId,
                        selectedAvatars: { socketId: playerSocketId },
                    },
                },
                { new: true },
            );

            if (!updatedGame) throw new NotFoundException('Joinable game not found');
            await this.softDeleteIfEmpty(updatedGame);
            return updatedGame;
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to leave joinable game: ${formatError(error)}`);
        }
    }

    async removeSocketSelections(playerSocketId: string): Promise<JoinableGame[]> {
        try {
            const selectedAvatarSocketKey = 'selectedAvatars.socketId';
            const reservedAvatarSocketKey = 'reservedAvatars.socketId';
            const games = await this.joinableGameModel.find({
                $or: [
                    { playerSocketIds: playerSocketId },
                    { characterCreationSocketIds: playerSocketId },
                    { [selectedAvatarSocketKey]: playerSocketId },
                    { [reservedAvatarSocketKey]: playerSocketId },
                ],
            });

            if (!games.length) return [];

            const updatedGames: JoinableGame[] = [];
            for (const game of games) {
                const updatedGame = await this.joinableGameModel.findOneAndUpdate(
                    { _id: game._id, deletedAt: { $exists: false } },
                    {
                        $pull: {
                            reservedAvatars: { socketId: playerSocketId },
                            characterCreationSocketIds: playerSocketId,
                            playerSocketIds: playerSocketId,
                            selectedAvatars: { socketId: playerSocketId },
                        },
                    },
                    { new: true },
                );
                if (updatedGame) {
                    await this.softDeleteIfEmpty(updatedGame);
                    updatedGames.push(updatedGame);
                }
            }
            return updatedGames;
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Failed to remove socket selections: ${formatError(error)}`);
        }
    }

    private isJoinableGameEmpty(joinableGame: Pick<JoinableGame, 'playerSocketIds' | 'currentPlayers'>): boolean {
        return (joinableGame.currentPlayers ?? joinableGame.playerSocketIds?.length ?? 0) === 0;
    }

    private shouldSoftDeleteGameWithoutLobby(joinableGame: Pick<JoinableGame, '_id'>): boolean {
        const rawId = joinableGame._id;
        if (!rawId) return true;

        try {
            const createdAt = new Types.ObjectId(String(rawId)).getTimestamp().getTime();
            return Date.now() - createdAt >= STALE_JOINABLE_GAME_WITHOUT_LOBBY_MS;
        } catch {
            return true;
        }
    }

    private replaceSocketId(socketIds: string[], previousSocketId: string, nextSocketId: string): string[] {
        return [...new Set(socketIds.map((socketId) => socketId === previousSocketId ? nextSocketId : socketId))];
    }

    private replaceAvatarSocketId<T extends { socketId: string; avatar: string }>(avatarStates: T[], previousSocketId: string,
        nextSocketId: string): T[] {
        const dedupedStates = new Map<string, T>();

        for (const avatarState of avatarStates) {
            const normalizedState = avatarState.socketId === previousSocketId
                ? { ...avatarState, socketId: nextSocketId }
                : avatarState;
            dedupedStates.set(`${normalizedState.socketId}:${normalizedState.avatar}`, normalizedState);
        }

        return [...dedupedStates.values()];
    }

    private async softDeleteIfEmpty(joinableGame: JoinableGame): Promise<void> {
        if (!this.isJoinableGameEmpty(joinableGame) || !joinableGame._id) return;
        await this.softDeleteMany([String(joinableGame._id)]);
    }

    private async softDeleteMany(ids: string[]): Promise<void> {
        if (!ids.length) return;
        await this.joinableGameModel.updateMany(
            { _id: { $in: ids }, deletedAt: { $exists: false } },
            { $set: { deletedAt: new Date(), isDeleted: true } },
        );
    }
}
