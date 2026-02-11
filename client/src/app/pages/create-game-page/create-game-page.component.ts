import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CREATE_GAME_MAX_DESCRIPTION_LENGTH, CREATE_GAME_MAX_NAME_LENGTH, CREATE_GAME_MIN_NAME_LENGTH } from '@app/constants/consts';
import { EditBoardService } from '@app/services/edit-board.service';
import { GameTransferService } from '@app/services/game-transfer/game-transfer.service';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';

@Component({
    selector: 'app-create-game-page',
    templateUrl: './create-game-page.component.html',
    styleUrls: ['./create-game-page.component.scss'],
    imports: [CommonModule, FormsModule],
})
export class CreateGamePageComponent {
    readonly maxNameLength = CREATE_GAME_MAX_NAME_LENGTH;
    readonly maxDescriptionLength = CREATE_GAME_MAX_DESCRIPTION_LENGTH;
    readonly minNameLength = CREATE_GAME_MIN_NAME_LENGTH;
    errorMessage = '';
    showError = false;
    editService = inject(EditBoardService);

    newGame: Game = {
        name: '',
        description: '',
        size: 10,
        mode: 1,
        grid: [[]],
        isHidden: false,
        lastModified: new Date(0),
        listIndex: 0,
        objects: { spawn: [] },
        previewImage: '',
    };

    constructor(
        private readonly gameTransferService: GameTransferService,
        private readonly router: Router,
        private readonly gameService: GameService,
    ) {}

    ngOnInit(): void {
        this.editService.boardId = undefined;
        sessionStorage.clear();
    }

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

        if (this.newGame.name.length < this.minNameLength) {
            this.displayError(`Le nom du jeu doit contenir au moins ${this.minNameLength} caractères.`);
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
                this.gameTransferService.setGame(createdGame);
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
