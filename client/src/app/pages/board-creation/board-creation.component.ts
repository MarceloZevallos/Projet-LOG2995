import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';
import { GameMode, Size } from '@app/constants/board.constants';
import { GAME_SIZES, type GameSize } from '@app/interfaces/game-config';
import { BoardCreationFacadeService } from '@app/services/board/board-creation-facade.service';

interface BoardSizeOption {
    size: Size;
    info: GameSize;
}

@Component({
    selector: 'app-board-creation',
    templateUrl: './board-creation.component.html',
    styleUrls: ['./board-creation.component.scss'],
    standalone: true,
    imports: [CommonModule, MatButtonModule, MatCardModule, RouterLink],
})
export class BoardCreationComponent {
    private readonly boardCreationFacade = inject(BoardCreationFacadeService);

    selectedMode: GameMode = GameMode.Classic;
    selectedSize: Size = Size.Small;

    readonly gameModeEnum = GameMode;
    readonly sizeOptions: BoardSizeOption[] = [Size.Small, Size.Medium, Size.Large].map((size) => ({
        size,
        info: this.getSizeInfo(size),
    }));

    get selectedSizeInfo(): GameSize {
        return this.getSizeInfo(this.selectedSize);
    }

    proceedToEditor(): void {
        void this.boardCreationFacade.proceedToEditor(this.selectedMode, this.selectedSize);
    }

    selectMode(mode: GameMode): void {
        this.selectedMode = mode;
    }

    selectSize(size: Size): void {
        this.selectedSize = size;
    }

    private getSizeInfo(size: Size): GameSize {
        return GAME_SIZES[size.toLowerCase()];
    }
}
