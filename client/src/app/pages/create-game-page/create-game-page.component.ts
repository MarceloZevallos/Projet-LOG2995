import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BoardCreationService } from '@app/services/board-creation.service';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';

@Component({
    selector: 'app-create-game-page',
    templateUrl: './create-game-page.component.html',
    styleUrls: ['./create-game-page.component.scss'],
    imports: [CommonModule, FormsModule],
})
export class CreateGamePageComponent {
    readonly maxNameLength = 32;
    readonly maxDescriptionLength = 140;
    errorMessage = '';
    showError = false;

    newGame: Game = {
        name: '',
        description: '',
        size: 10,
        mode: 1,
        grid: [[]],
        isHidden: false,
        lastModified: new Date(0),
        listIndex: 0,
        startPoints: [],
        previewImage: '',
    };

    constructor(
        private readonly gameService: GameService,
        private readonly boardCreationService: BoardCreationService,
        private router: Router,
    ) {}

    displayError(message: string): void {
        this.errorMessage = message;
        this.showError = true;
    }

    clearError(): void {
        this.showError = false;
        this.errorMessage = '';
    }

    validateUserInputs(): boolean {
        if (!this.newGame.name || this.newGame.name.trim().length === 0) {
            this.displayError('Le nom du jeu ne peut pas être vide ou uniquement des espaces.');
            return false;
        }

        if (this.newGame.name.length > this.maxNameLength) {
            this.displayError(`Le nom du jeu ne peut pas dépasser ${this.maxNameLength} caractères.`);
            return false;
        }

        if (this.newGame.description && this.newGame.description.length > this.maxDescriptionLength) {
            this.displayError(`La description ne peut pas dépasser ${this.maxDescriptionLength} caractères.`);
            return false;
        }

        return true;
    }

    createGame(): void {
        if (!this.validateUserInputs()) {
            return;
        }

        // Create a temporary valid grid (10x10 with >50% terrain coverage)
        const size = this.newGame.size;
        const tempGrid: number[][] = [];
        for (let i = 0; i < size; i++) {
            const row: number[] = [];
            for (let j = 0; j < size; j++) {
                // Fill with terrain tiles (value 1) to meet 50% requirement
                row.push(1);
            }
            tempGrid.push(row);
        }

        const gameData = {
            name: this.newGame.name,
            description: this.newGame.description,
            size: this.newGame.size,
            mode: this.newGame.mode,
            grid: tempGrid,
            isHidden: false,
            lastModified: new Date(),
            listIndex: 0,
            startPoints: [
                { row: 0, col: 0 },
                { row: 0, col: size - 1 },
                { row: size - 1, col: 0 },
                { row: size - 1, col: size - 1 },
            ],
            previewImage: '',
        };

        this.gameService.createGame(gameData).subscribe({
            next: (createdGame: Game) => {
                this.boardCreationService.setCreatedGame(createdGame);
                this.router.navigate(['/board-creation']);
            },
            error: () => {
                this.displayError('Erreur lors de la création du jeu.');
            },
        });
    }

    cancel(): void {
        this.router.navigate(['/administrator']);
    }
}
