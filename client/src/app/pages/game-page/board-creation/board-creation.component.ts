import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { Router } from '@angular/router';
import { GAME_SIZES, type GameSize } from '@app/interfaces/game-config';
import { BoardCreationService } from '@app/services/board-creation.service';
import { GameService } from '@app/services/game/game.service';
import { GridService } from '@app/services/grid.service';

@Component({
    selector: 'app-board-creation',
    templateUrl: './board-creation.component.html',
    styleUrls: ['./board-creation.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule, MatRadioModule, MatButtonModule, MatCardModule],
})
export class BoardCreationComponent {
    selectedMode: 'classic' | 'ctf' = 'classic';
    selectedSize: 'small' | 'medium' | 'large' = 'small';
    // sizeKeys: Array<'small' | 'medium' | 'large'> = ['small', 'medium', 'large'];
    sizeKeys: string[] = ['small', 'medium', 'large'];
    gameSizes = GAME_SIZES;

    boardCreationService = inject(BoardCreationService);
    gridService = inject(GridService);
    gameService = inject(GameService);

    constructor(private router: Router) {}

    get selectedSizeInfo(): GameSize | null {
        return this.gameSizes[this.selectedSize] || null;
    }

    proceedToEditor(): void {
        this.gridService.setConfig(this.selectedMode, this.selectedSize);
        const createdGame = this.boardCreationService.getCreatedGame();
        if (createdGame) {
            if (this.selectedSize === 'small') {
                createdGame.size = GAME_SIZES.small.gridSize;
            } else if (this.selectedSize === 'medium') {
                createdGame.size = GAME_SIZES.medium.gridSize;
            } else if (this.selectedSize === 'large') {
                createdGame.size = GAME_SIZES.large.gridSize;
            }
            if (this.selectedMode === 'classic') {
                createdGame.mode = 1;
            } else if (this.selectedMode === 'ctf') {
                createdGame.mode = 2;
            }
            this.gameService.updateGame(createdGame._id as string, createdGame).subscribe({
                next: (updatedGame) => {
                    this.boardCreationService.setCreatedGame(updatedGame);
                    this.router.navigate(['/editor']);
                },
                error: (err) => {
                    alert('Erreur lors de la mise à jour du jeu : ' + err.message);
                },
            });


        } else {
            alert('Erreur lors de la récupération du jeu créé.');
            return;
        }


    }
}
