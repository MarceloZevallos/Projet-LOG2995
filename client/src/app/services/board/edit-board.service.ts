import { inject, Injectable } from '@angular/core';
import { Grid } from '@app/classes/grid';
import { MODE_ID_TO_STRING, SIZE_ID_TO_STRING } from '@app/constants/board-mapping.constants';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { GameService } from '@app/services/game/game.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { Game, GameObjects } from '@common/game';
import { firstValueFrom } from 'rxjs';
import { BoardGridService } from './board-grid.service';

@Injectable({
    providedIn: 'root',
})
export class EditBoardService {
    private readonly gameService = inject(GameService);
    private readonly boardGridService = inject(BoardGridService);
    private readonly notificationService = inject(NotificationService);

    boardId: string | undefined;
    objects: GameObjects | undefined;

    async getBoard(): Promise<Board | null> {
        try {
            const response = await firstValueFrom(this.gameService.getAllGames());
            if (response) {
                const game = response.find((candidateGame) => candidateGame._id === this.boardId);
                if (game) {
                    const board = this.gameToBoard(game);
                    this.objects = game.objects;
                    return board;
                }
            }
            return null;
        } catch (error) {
            this.notificationService.showError(`Erreur lors de la recherche du jeu: ${error}`);
            return null;
        }
    }

    private gameToBoard(game: Game): Board {
        const size = SIZE_ID_TO_STRING.get(game.size) ?? Size.Small;
        const grid: Grid = this.boardGridService.gameGridToBoardGrid(game.grid, game.size);
        const board: Board = {
            name: game.name,
            description: game.description,
            size,
            mode: MODE_ID_TO_STRING.get(game.mode) ?? GameMode.Classic,
            grid,
        };
        return board;
    }

    getObjects(): GameObjects {
        const objects: GameObjects = {
            spawn: this.objects?.spawn ?? [],
            flag: this.objects?.flag ?? [],
            attackSanctuaries: this.objects?.attackSanctuaries ?? [],
            healthSanctuaries: this.objects?.healthSanctuaries ?? [],
        };
        return objects;
    }

    resetId(): void {
        this.boardId = undefined;
        sessionStorage.removeItem('id');
    }
}
