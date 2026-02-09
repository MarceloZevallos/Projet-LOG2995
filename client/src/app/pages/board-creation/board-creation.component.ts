import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { Router, RouterLink } from '@angular/router';
import { GAME_SIZES, type GameSize } from '@app/interfaces/game-config';
import { BoardCreationService } from '@app/services/board-creation.service';
import { GridService } from '@app/services/grid.service';

@Component({
    selector: 'app-board-creation',
    templateUrl: './board-creation.component.html',
    styleUrls: ['./board-creation.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule, MatRadioModule, MatButtonModule, MatCardModule, RouterLink],
})
export class BoardCreationComponent {
    selectedMode: 'classic' | 'ctf' = 'classic';
    selectedSize: 'small' | 'medium' | 'large' = 'small';
    // sizeKeys: Array<'small' | 'medium' | 'large'> = ['small', 'medium', 'large'];
    sizeKeys: string[] = ['small', 'medium', 'large'];
    gameSizes = GAME_SIZES;

    boardCreationService = inject(BoardCreationService);
    gridService = inject(GridService);

    constructor(private router: Router) {}

    get selectedSizeInfo(): GameSize | null {
        return this.gameSizes[this.selectedSize] || null;
    }

    proceedToEditor(): void {
        this.gridService.setConfig(this.selectedMode, this.selectedSize);
        this.router.navigate(['/editor']);
    }

    loadExistingGame(): void {
        const sampleState = this.boardCreationService.createSampleExistingState();
        this.boardCreationService.setExistingGameState(sampleState);
        this.router.navigate(['/editor']);
    }
}
