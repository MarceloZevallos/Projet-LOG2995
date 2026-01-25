import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatRadioModule } from '@angular/material/radio';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { GameConfig, GAME_SIZES, type GameSize } from '@app/interfaces/game-config';
import { GameCreationService } from '@app/services/game-creation.service';

@Component({
    selector: 'app-game-creation',
    templateUrl: './game-creation.component.html',
    styleUrls: ['./game-creation.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule, MatRadioModule, MatButtonModule, MatCardModule],
})
export class GameCreationComponent {
    selectedMode: 'classic' | 'ctf' = 'classic';
    selectedSize: 'small' | 'medium' | 'large' = 'small';
    sizeKeys: Array<'small' | 'medium' | 'large'> = ['small', 'medium', 'large'];
    gameSizes = GAME_SIZES;

    constructor(private gameCreationService: GameCreationService, private router: Router) {}

    get selectedSizeInfo(): GameSize | null {
        return this.gameSizes[this.selectedSize] || null;
    }

    proceedToEditor(): void {
        const config: GameConfig = {
            mode: this.selectedMode,
            size: this.selectedSize,
        };
        this.gameCreationService.setNewGameConfig(config);
        this.router.navigate(['/game-editor']);
    }

    loadExistingGame(): void {
        const sampleState = this.gameCreationService.createSampleExistingState();
        this.gameCreationService.setExistingGameState(sampleState);
        this.router.navigate(['/game-editor']);
    }
}
