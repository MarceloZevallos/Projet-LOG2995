import { JoinableGame } from '@app/model/database/joinable-game';
import { CreateJoinableGameDto } from '@app/model/dto/joinable-game/create-joinable-game.dto';
import {
    getVirtualSelectedAvatars,
    mergeSelectedAvatars,
    replaceAvatarSocketId,
    replaceSocketId,
} from '@app/services/joinable-game/joinable-game-avatar.utils';
import { buildSocketSelectionCleanupUpdate, buildSocketSelectionLookup } from '@app/services/joinable-game/joinable-game-socket-cleanup.utils';
import { LobbyService } from '@app/services/lobby/lobby.service';
import { Lobby } from '@app/services/lobby/lobby.types';
import { isJoinableGameFull } from '@common/joinable-game.utils';
import { formatError } from '@app/utils/utils';
import { JoinableGameAvailability, JoinableGameAvailabilityReasonCode } from '@common/joinable-game';
import { ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

const STALE_JOINABLE_GAME_WITHOUT_LOBBY_MS = 15000;

@Injectable()
export class JoinableGameService {
    constructor(
        @InjectModel(JoinableGame.name) private readonly joinableGameModel: Model<JoinableGame>,
        private readonly logger: Logger,
        private readonly lobbyService: LobbyService,
    ) {}

    async getJoinableGame(id: string): Promise<JoinableGame> {
        const joinableGame = await this.joinableGameModel.findOne({ _id: id, deletedAt: { $exists: false } });
        if (!joinableGame) throw new NotFoundException('Partie joignable introuvable.');
        return this.withLobbyState(joinableGame, this.getLobbyForJoinableGame(joinableGame));
    }

    async getJoinableGameAvailability(id: string, playerSocketId?: string): Promise<JoinableGameAvailability> {
        const joinableGame = await this.getJoinableGame(id);
        const lobby = this.lobbyService.getLobby(joinableGame.roomId);
        if (!lobby) {
            return { available: false, reason: JoinableGameAvailabilityReasonCode.Closed, joinableGame };
        }
        if (lobby.locked) {
            return { available: false, reason: JoinableGameAvailabilityReasonCode.Locked, joinableGame: { ...joinableGame, locked: true } };
        }

        const hasReservedSlot = !!playerSocketId && (joinableGame.characterCreationSocketIds ?? []).includes(playerSocketId);
        if (isJoinableGameFull(joinableGame) && !hasReservedSlot) {
            return { available: false, reason: JoinableGameAvailabilityReasonCode.Full, joinableGame };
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
            if (!isJoinableGameFull(joinableGameWithState)) {
                activeGames.push(joinableGameWithState);
            }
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
            this.logger.error(`Echec de creation de la partie joignable : ${formatError(error)}`);
            throw new InternalServerErrorException(`Echec de creation de la partie joignable : ${formatError(error)}`);
        }
    }

    async transferSocketSelections(joinableGameId: string, previousSocketId: string, nextSocketId: string): Promise<JoinableGame | null> {
        if (!previousSocketId || previousSocketId === nextSocketId) {
            return null;
        }

        const joinableGame = await this.joinableGameModel.findOne({ _id: joinableGameId, deletedAt: { $exists: false } });
        if (!joinableGame) return null;

        return this.joinableGameModel.findOneAndUpdate(
            { _id: joinableGameId, deletedAt: { $exists: false } },
            {
                $set: {
                    playerSocketIds: replaceSocketId(joinableGame.playerSocketIds ?? [], previousSocketId, nextSocketId),
                    characterCreationSocketIds: replaceSocketId(
                        joinableGame.characterCreationSocketIds ?? [],
                        previousSocketId,
                        nextSocketId,
                    ),
                    selectedAvatars: replaceAvatarSocketId(joinableGame.selectedAvatars ?? [], previousSocketId, nextSocketId),
                    reservedAvatars: replaceAvatarSocketId(joinableGame.reservedAvatars ?? [], previousSocketId, nextSocketId),
                },
            },
            { new: true },
        ).then((updatedJoinableGame) => {
            if (!updatedJoinableGame) return null;
            return this.withLobbyState(updatedJoinableGame, this.getLobbyForJoinableGame(updatedJoinableGame));
        });
    }

    async joinJoinableGame(joinableGameId: string, playerSocketId: string, selectedAvatar: string): Promise<JoinableGame> {
        try {
            const joinableGame = await this.getJoinableGame(joinableGameId);
            const avatarAlreadySelected = (joinableGame.selectedAvatars ?? []).some(
                (selection) => selection.avatar === selectedAvatar && selection.socketId !== playerSocketId,
            );
            if (avatarAlreadySelected) {
                throw new ConflictException('Le personnage a deja ete selectionne.');
            }

            const avatarReservedByAnotherPlayer = (joinableGame.reservedAvatars ?? []).some(
                (reservation) => reservation.avatar === selectedAvatar && reservation.socketId !== playerSocketId,
            );
            if (avatarReservedByAnotherPlayer) {
                throw new ConflictException('Le personnage est reserve par un autre joueur.');
            }

            await this.joinableGameModel.updateOne(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                { $pull: { selectedAvatars: { socketId: playerSocketId } } },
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
            if (!updatedJoinableGame) throw new NotFoundException('Partie joignable introuvable.');
            return this.withLobbyState(updatedJoinableGame, this.getLobbyForJoinableGame(updatedJoinableGame));
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Echec de la jonction a la partie joignable : ${formatError(error)}`);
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
                if (exists) throw new ConflictException('La partie joignable a deja ete supprimee.');
                throw new NotFoundException('Impossible de trouver la partie joignable.');
            }
            if (updated.isDeleted) throw new ConflictException('La partie joignable a deja ete supprimee.');
            updated.isDeleted = true;
            await updated.save();
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Echec de suppression de la partie joignable : ${formatError(error)}`);
        }
    }

    async deleteJoinableGameByRoomId(roomId: string): Promise<void> {
        const joinableGame = await this.joinableGameModel.findOne({ roomId, deletedAt: { $exists: false } });
        if (!joinableGame?._id) return;
        await this.deleteJoinableGame(String(joinableGame._id));
    }

    async updateSelectedAvatars(
        id: string,
        newAvatar: string,
        previousAvatar?: string,
        playerSocketId?: string,
    ): Promise<JoinableGame['selectedAvatars']> {
        try {
            if (previousAvatar && previousAvatar !== newAvatar) {
                await this.joinableGameModel.updateOne({ _id: id }, { $pull: { selectedAvatars: { avatar: previousAvatar } } });
            }

            const payloadSocketId = playerSocketId ?? 'unknown';
            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: id },
                { $addToSet: { selectedAvatars: { socketId: payloadSocketId, avatar: newAvatar } } },
                { new: true },
            );
            if (!updatedJoinableGame) throw new NotFoundException('Partie joignable introuvable.');
            return this.withLobbyState(updatedJoinableGame, this.getLobbyForJoinableGame(updatedJoinableGame)).selectedAvatars ?? [];
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Echec de la mise a jour des avatars selectionnes : ${formatError(error)}`);
        }
    }

    async joinCharacterCreation(joinableGameId: string, playerSocketId: string): Promise<JoinableGame> {
        try {
            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                { $addToSet: { characterCreationSocketIds: playerSocketId } },
                { new: true },
            );
            if (!updatedJoinableGame) throw new NotFoundException('Partie joignable introuvable.');
            return this.withLobbyState(updatedJoinableGame, this.getLobbyForJoinableGame(updatedJoinableGame));
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Echec de l'ajout du joueur a la creation de personnage : ${formatError(error)}`);
        }
    }

    async reserveAvatar(joinableGameId: string, playerSocketId: string, selectedAvatar: string): Promise<JoinableGame> {
        try {
            const joinableGame = await this.getJoinableGame(joinableGameId);
            const alreadySelected = ((joinableGame.selectedAvatars ?? []) as unknown[]).some((selection) => {
                if (selection && typeof selection === 'object' && 'avatar' in selection) {
                    return (selection as { avatar: string }).avatar === selectedAvatar;
                }
                return false;
            });
            if (alreadySelected) throw new ConflictException('Cet avatar est deja selectionne.');

            const reservedAvatars = joinableGame.reservedAvatars ?? [];
            const avatarReservedByAnotherPlayer = reservedAvatars.some(
                (reservation) => reservation.avatar === selectedAvatar && reservation.socketId !== playerSocketId,
            );
            if (avatarReservedByAnotherPlayer) {
                throw new ConflictException('Cet avatar est deja reserve.');
            }

            const newReservedAvatars = reservedAvatars.filter((reservation) => reservation.socketId !== playerSocketId);
            newReservedAvatars.push({ socketId: playerSocketId, avatar: selectedAvatar });

            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                { reservedAvatars: newReservedAvatars },
                { new: true },
            );
            if (!updatedJoinableGame) throw new NotFoundException('Partie joignable introuvable.');
            return this.withLobbyState(updatedJoinableGame, this.getLobbyForJoinableGame(updatedJoinableGame));
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Echec de la reservation de l'avatar : ${formatError(error)}`);
        }
    }

    async unreserveAvatar(joinableGameId: string, playerSocketId: string, selectedAvatar: string): Promise<JoinableGame> {
        try {
            const updatedJoinableGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId, deletedAt: { $exists: false } },
                { $pull: { reservedAvatars: { socketId: playerSocketId, avatar: selectedAvatar } } },
                { new: true },
            );
            if (!updatedJoinableGame) throw new NotFoundException('Partie joignable introuvable.');
            return this.withLobbyState(updatedJoinableGame, this.getLobbyForJoinableGame(updatedJoinableGame));
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Echec de l'annulation de reservation de l'avatar : ${formatError(error)}`);
        }
    }

    async leaveJoinableGame(joinableGameId: string, playerSocketId: string): Promise<JoinableGame> {
        try {
            const updatedGame = await this.joinableGameModel.findOneAndUpdate(
                { _id: joinableGameId },
                buildSocketSelectionCleanupUpdate(playerSocketId),
                { new: true },
            );
            if (!updatedGame) throw new NotFoundException('Partie joignable introuvable.');
            await this.softDeleteIfEmpty(updatedGame);
            return this.withLobbyState(updatedGame, this.getLobbyForJoinableGame(updatedGame));
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Echec du retrait de la partie joignable : ${formatError(error)}`);
        }
    }

    async removeSocketSelections(playerSocketId: string): Promise<JoinableGame[]> {
        try {
            const games = await this.joinableGameModel.find(buildSocketSelectionLookup(playerSocketId));
            if (!games.length) return [];

            const updatedGames: JoinableGame[] = [];
            for (const game of games) {
                const updatedGame = await this.joinableGameModel.findOneAndUpdate(
                    { _id: game._id, deletedAt: { $exists: false } },
                    buildSocketSelectionCleanupUpdate(playerSocketId),
                    { new: true },
                );
                if (updatedGame) {
                    await this.softDeleteIfEmpty(updatedGame);
                    updatedGames.push(this.withLobbyState(updatedGame, this.getLobbyForJoinableGame(updatedGame)));
                }
            }
            return updatedGames;
        } catch (error: unknown) {
            if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
            throw new InternalServerErrorException(`Echec du nettoyage des selections du socket : ${formatError(error)}`);
        }
    }

    private withLobbyState(joinableGame: JoinableGame, lobby?: Lobby): JoinableGame {
        const snapshot =
            typeof (joinableGame as { toObject?: () => JoinableGame }).toObject === 'function'
                ? (joinableGame as unknown as { toObject: () => JoinableGame }).toObject()
                : { ...joinableGame };
        return {
            ...snapshot,
            selectedAvatars: mergeSelectedAvatars(snapshot.selectedAvatars ?? [], getVirtualSelectedAvatars(lobby)),
            currentPlayers: lobby?.players.length ?? snapshot.playerSocketIds?.length ?? 0,
            locked: lobby?.locked ?? false,
        };
    }

    private getLobbyForJoinableGame(joinableGame: JoinableGame): Lobby | undefined {
        return this.lobbyService.getLobby(joinableGame.roomId);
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

