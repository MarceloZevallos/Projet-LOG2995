import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { Router } from '@angular/router';
import { GAME_SIZES, type GameSize } from '@app/interfaces/game-config';
import { BoardCreationService } from '@app/services/board-creation.service';
import { BoardService } from '@app/services/board.service';
import { GameService } from '@app/services/game/game.service';
// import { GridService } from '@app/services/grid.service';

@Component({
    selector: 'app-board-creation',
    templateUrl: './board-creation.component.html',
    styleUrls: ['./board-creation.component.scss'],
    imports: [CommonModule, FormsModule, MatRadioModule, MatButtonModule, MatCardModule],
})
export class BoardCreationComponent {
    selectedMode: 'classic' | 'ctf' = 'classic';
    selectedSize: 'Small' | 'Medium' | 'Large' = 'Small';
    sizeKeys: string[] = ['Small', 'Medium', 'Large'];
    gameSizes = GAME_SIZES;

    boardCreationService = inject(BoardCreationService);
    // gridService = inject(GridService);
    gameService = inject(GameService);

    boardService = inject(BoardService);

    constructor(private router: Router) {}

    get selectedSizeInfo(): GameSize | null {
        return GAME_SIZES[this.selectedSize.toLowerCase()] || null;
    }

    proceedToEditor(): void {
        this.boardService.setConfig(this.selectedMode, this.selectedSize);
        this.router.navigate(['/editor']);
    }

    // proceedToEditor(): void {
    //     this.gridService.setConfig(this.selectedMode, this.selectedSize);
    //     const createdGame = this.boardCreationService.getCreatedGame();
    //     if (createdGame) {
    //         if (this.selectedSize === 'Small') {
    //             createdGame.size = GAME_SIZES.small.gridSize;
    //         } else if (this.selectedSize === 'Medium') {
    //             createdGame.size = GAME_SIZES.medium.gridSize;
    //         } else if (this.selectedSize === 'Large') {
    //             createdGame.size = GAME_SIZES.large.gridSize;
    //         }
    //         if (this.selectedMode === 'classic') {
    //             createdGame.mode = 1;
    //         } else if (this.selectedMode === 'ctf') {
    //             createdGame.mode = 2;
    //         }
    //         this.gameService.updateGame(createdGame._id as string, createdGame).subscribe({
    //             next: (updatedGame) => {
    //                 this.boardCreationService.setCreatedGame(updatedGame);
    //                 this.router.navigate(['/editor']);
    //             },
    //             error: (err) => {
    //                 alert('Erreur lors de la mise à jour du jeu : ' + err.message);
    //             },
    //         });
    //     } else {
    //         alert('Erreur lors de la récupération du jeu créé.');
    //         return;
    //     }
    // }
}
