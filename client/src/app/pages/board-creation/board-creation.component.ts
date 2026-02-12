import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { Router } from '@angular/router';
import { SizeKey } from '@app/classes/grid';
import { GAME_SIZES, type GameSize } from '@app/interfaces/game-config';
import { BoardCreationService } from '@app/services/board-creation.service';
import { BoardService } from '@app/services/board.service';
import { EditBoardService } from '@app/services/edit-board.service';
import { GameTransferService } from '@app/services/game/game-transfer/game-transfer.service';
import { GameService } from '@app/services/game/game.service';
import { GridService } from '@app/services/game/grid/grid.service';
import { Game } from '@common/game';

@Component({
    selector: 'app-board-creation',
    templateUrl: './board-creation.component.html',
    styleUrls: ['./board-creation.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule, MatRadioModule, MatButtonModule, MatCardModule],
})
export class BoardCreationComponent {
    selectedMode: 'classic' | 'ctf' = 'classic';
    selectedSize: SizeKey = 'Small';
    sizeKeys: SizeKey[] = ['Small', 'Medium', 'Large'];
    gameSizes = GAME_SIZES;

    boardCreationService = inject(BoardCreationService);
    boardService = inject(BoardService);
    editService = inject(EditBoardService);
    gridService = inject(GridService);
    constructor(private router: Router, private gameTransferService: GameTransferService, private gameService: GameService) {}

    get selectedSizeInfo(): GameSize | null {
        return this.gameSizes[this.selectedSize.toLowerCase()] || null;
    }

    proceedToEditor(): void {
        this.editService.resetId();
        this.gridService.setConfig(this.selectedMode, this.selectedSize);
        this.boardService.setConfig(this.selectedMode, this.selectedSize);
        const game: Game | null = this.gameTransferService.getGame();

        if (game && game._id) {
            const updateData = {
                mode: this.selectedMode === 'classic' ? 1 : 2,
                size: this.gameSizes[this.selectedSize.toLowerCase()].gridSize,
            };

            this.gameService.updateGame(game._id, updateData).subscribe({
                next: () => {
                    this.gameTransferService.clearGame();
                    this.router.navigate(['/editor']);
                },
                error: () => {
                    alert('Impossible de mettre à jour le jeu. Vérifie ta connexion et réessaie.');
                },
            });
        } else {
            this.router.navigate(['/editor']);
        }
    }
}
