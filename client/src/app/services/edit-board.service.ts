import { inject, Injectable } from '@angular/core';
import { Grid, SizeKey } from '@app/classes/grid';
import { Board } from '@app/interfaces/board';
import { Game, GameObjects } from '@common/game';
import { firstValueFrom } from 'rxjs';
import { BoardService } from './board.service';
import { GameService } from './game/game.service';

const BASE_ID = 0;
const WATER_ID = 1;
const ICE_ID = 2;
const WALL_ID = 3;

const SMALL_ID = 10;
const MEDIUM_ID = 15;
const LARGE_ID = 20;

export const SIZE_ID_TO_STRING: Map<number, SizeKey> = new Map<number, SizeKey>([
    [SMALL_ID, 'Small'],
    [MEDIUM_ID, 'Medium'],
    [LARGE_ID, 'Large'],
]);

const MODE_ID_TO_STRING: Map<number, string> = new Map<number, string>([
    [1, 'classic'],
    [2, 'ctf'],
]);

export const TILE_ID_TO_NAME: Map<number, string> = new Map<number, string>([
    [BASE_ID, 'base'],
    [WATER_ID, 'water'],
    [ICE_ID, 'ice'],
    [WALL_ID, 'wall'],
]);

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
                const game = response.find(g => g._id === this.boardId);
                if (game) {
                    const board = this.gameToBoard(game);
                    this.objects = game.objects;
                    return board;
                }
            }
            return null;
        } catch (err) {
            alert(`Erreur lors de la recherche du jeu: ${err}`);
            return null;
        }
    }

    gameToBoard(game: Game): Board {
        const size = SIZE_ID_TO_STRING.get(game.size) ?? 'Small';
        const grid: Grid = this.boardService.gameGridToBoardGrid(game.grid, game.size);
        const board: Board = {
            name: game.name,
            description: game.description,
            size,
            mode: MODE_ID_TO_STRING.get(game.mode) ?? 'classic',
            grid,
        };
        return board;
    }

    resetId(): void {
        this.boardId = undefined;
        sessionStorage.removeItem('id');
    }
}
