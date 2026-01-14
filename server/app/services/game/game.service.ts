import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';

import { Game, GameDocument } from '@app/model/database/game';
import { CreateGameDto } from '@app/model/dto/game/create-game.dto';
import { UpdateGameDto } from '@app/model/dto/game/update-game.dto';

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
                grid: [[1, 1], [1, 1]]
            }
        ]

        this.logger.log('THIS ADDS DATA TO THE DATABASE, DO NOT USE OTHERWISE');
        await this.gameModel.insertMany(games);
    }

    async getAllGames(): Promise<Game[]> {
        return await this.gameModel.find({});
    }

    async getGame(id: string): Promise<Game> {
        return await this.gameModel.findById(id);
    }

    async addGame(game: CreateGameDto): Promise<Game> {
        if (!this.validateGame(game)) {
            return Promise.reject('Invalid course');
        }
        try {
            await this.gameModel.create(game);
        } catch (error) {
            return Promise.reject(`Failed to insert course: ${error}`);
        }
    }

    async deleteGame(id: string): Promise<Game> {
        try {
            const res = await this.gameModel.deleteOne({
                _id: id,
            });
            if (res.deletedCount === 0) {
                return Promise.reject('Could not find game');
            }
        } catch (error) {
            return Promise.reject(`Failed to delete game: ${error}`);
        }
    }

    async modifyGame(id: string, game: UpdateGameDto): Promise<Game> {
        const filterQuery = { _id: game };

        try {
            const res = await this.gameModel.updateOne(filterQuery, game);
            if (res.matchedCount === 0) {
                return Promise.reject('Could not find game');
            }
        } catch (error) {
            return Promise.reject(`Failed to update game: ${error}`);
        }
    }

    async getGameName(id: string): Promise<string> {
        const filterQuery = { _id: id };

        try {
            const res = await this.gameModel.findOne(filterQuery, {
                name: 1,
            });
            return res.name;
        } catch (error) {
            return Promise.reject(`Failed to get data: ${error}`);
        }
    }

    async getGameByName(name: string): Promise<Game> {
        const filterQuery: FilterQuery<Game> = { name: name };
        return await this.gameModel.findOne(filterQuery);
    }
    private validateGame(game: CreateGameDto): boolean {
        return game.name.length > 0 && game.size > 0;
    }

    async setVisibility(id: string, visibility: number): Promise<Game> {
        const filterQuery = { _id: id };

        try {
            const res = await this.gameModel.findOne(filterQuery);
            await this.gameModel.updateOne(filterQuery, { visibility: visibility });
            if (res === null) {
                return Promise.reject('Could not find game');
            }
        } catch (error) {
            return Promise.reject(`Failed to set visibility: ${error}.`);
        }
    }
}