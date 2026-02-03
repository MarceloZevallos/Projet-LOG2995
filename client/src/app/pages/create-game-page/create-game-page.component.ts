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

        this.gameService.createGame(this.newGame).subscribe({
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
