import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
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
    imports: [CommonModule, FormsModule, MatRadioModule, MatButtonModule, MatCardModule],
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

    private getSizeInfo(size: Size): GameSize {
        return GAME_SIZES[size.toLowerCase()];
    }
}
