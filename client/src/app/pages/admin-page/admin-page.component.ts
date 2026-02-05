import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AdminSocketService } from '@app/services/admin-socket.service';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';
import { Subscription } from 'rxjs';

@Component({
    selector: 'app-admin-page',
    templateUrl: './admin-page.component.html',
    styleUrls: ['./admin-page.component.scss'],
    imports: [CommonModule, FormsModule],
})
export class AdminPageComponent implements OnInit, OnDestroy {

    constructor(private readonly gameService: GameService, private router: Router, private adminSocketService: AdminSocketService) {}
    gameList: Game[] = [];
    length: number = 0;
    private gamesUpdatedSubscription: Subscription | undefined;

    ngOnInit(): void {
        this.loadGames();

        this.gamesUpdatedSubscription = this.adminSocketService.onGamesUpdated().subscribe(() => {
            this.loadGames();
        });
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
        this.router.navigate([`editor/`]);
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
                error: () => {
                    return;
                },

            });

        }
    }

    openCreateGameForm(): void {
        this.router.navigate(['/administrator/game-creation']);
    }

    goToHome(): void {
        this.router.navigate(['/home']);
    }

    goToEditor(): void {
        this.router.navigate(['/editor/']);
    }

    ngOnDestroy(): void {
        if (this.gamesUpdatedSubscription) {
            this.gamesUpdatedSubscription.unsubscribe();
        }
        this.adminSocketService.disconnect();
    }
}