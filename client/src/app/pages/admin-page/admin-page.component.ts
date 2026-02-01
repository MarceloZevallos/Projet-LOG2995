import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';

const NOT_FOUND = 404;
const CONFLICT = 409;

@Component({
    selector: 'app-admin-page',
    templateUrl: './admin-page.component.html',
    styleUrls: ['./admin-page.component.scss'],
    imports: [CommonModule, FormsModule],
})
export class AdminPageComponent implements OnInit {

    showCreateGameForm = false;


    constructor(private readonly gameService: GameService, private router: Router) {}
    gameList: Game[] = [];
    length: number = 0;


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

    ngOnInit(): void {
        this.loadGames();
    }

    loadGames(): void {
        this.gameService.getAllGames().subscribe({
            next: (games) => {
                if (games) {
                    this.gameList = games;
                    this.length = games.length;
                }
            },
            error: () => {
                return;
            },
        });
    }

    createGrid(game: Game): number[] {
        const taille = game.size;
        const gridArray = [];
        for (let i = 0; i < taille * taille; i++) {
            gridArray.push(i);
        }
        return gridArray;
    }

    enterEditionMode(): void {
        this.router.navigate([`/editor`]);
    }

    changeVisibility(game: Game): void {

        this.gameService.changeVisibility(game).subscribe({
            next: (updatedGame) => {
                if (updatedGame) {
                    game.isHidden = updatedGame.isHidden;
                }
            },
            error: () => {
                return;
            },
        });
    }

    deleteGame(game: Game): void {
        const confirmation = confirm(`Êtes-vous sûr de vouloir supprimer le jeu "${game.name}" ?`);
        if (confirmation) {
            this.gameService.deleteGame(game).subscribe({

                next: () => {
                    this.gameList = this.gameList.filter(g => g._id !== game._id);
                    this.length = this.gameList.length;
                },
                error: (err) => {
                    if (err.status === CONFLICT) {
                        alert('Ce jeu a déjà été supprimé par un autre utilisateur.');
                    } else if (err.status === NOT_FOUND) {
                        alert(`Ce jeu n'existe plus.`);
                    } else {
                        alert(`Erreur lors de la suppression (HTTP ${err.status}).`);
                    }
                },
            });
        }
    }

    openCreateGameForm(): void {
        this.showCreateGameForm = true;
    }

    closeCreateGameForm(): void {
        this.showCreateGameForm = false;
    }

    goToHome(): void {
        this.router.navigate(['/home']);
    }

    createGame(): void {

        this.gameService.createGame(this.newGame).subscribe({
            next: (createdGame) => {
                createdGame.lastModified = new Date();
                createdGame.listIndex = this.gameList.length + 1;
                this.gameList.push(createdGame);
                this.closeCreateGameForm();
            },
            error: () => {
                this.closeCreateGameForm();
                return;
            },
        });
    }
}