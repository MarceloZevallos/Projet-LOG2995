import { inject, Injectable } from '@angular/core';
import { Grid, SizeKey } from '@app/classes/grid';
import { Board } from '@app/interfaces/board';
import { Game, GameObjects } from '@common/game';
import { firstValueFrom } from 'rxjs';
import { BoardService } from './board.service';
import { GameService } from './game/game.service';

const SIZE_ID_TO_STRING: { [key: number]: SizeKey } = {
    10: 'Small',
    15: 'Medium',
    20: 'Large',
};

const MODE_ID_TO_STRING: { [key: number]: string } = {
    1: 'classic',
    2: 'ctf',
};

export const TILE_ID_TO_NAME: { [key: number]: string } = {
    0: 'base',
    1: 'water',
    2: 'ice',
    3: 'wall',
};

@Injectable({
    providedIn: 'root',
})
export class EditBoardService {
    gameService = inject(GameService);
    boardService = inject(BoardService);

    boardId: string | undefined;
    objects: GameObjects | undefined;

    async getBoard(): Promise<Board | null> {
        try {
            const response = await firstValueFrom(this.gameService.getAllGames());
            if (response) {
                const game = response.find(game => game._id === this.boardId);
                if (game) {
                    const board = this.gameToBoard(game);
                    this.objects = game.objects;
                    return board;
                }
            }
            return null;
        } catch (err) {
            console.error('Error fetching board:', err);
            return null;
        }
    }

    gameToBoard(game: Game): Board {
        const size = SIZE_ID_TO_STRING[game.size];
        const grid: Grid = this.boardService.gameGridToBoardGrid(game.grid, game.size);
        const board: Board = {
            name: game.name,
            description: game.description,
            size: size,
            mode: MODE_ID_TO_STRING[game.mode],
            grid: grid,
        };
        return board;
    }
}
