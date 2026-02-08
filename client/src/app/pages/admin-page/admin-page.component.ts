import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CONFLICT, NOT_FOUND } from '@app/constants/consts';
import { AdminSocketService } from '@app/services/admin-socket.service';
import { GameService } from '@app/services/game/game.service';
import { GridUtilsService } from '@app/services/grid-utils.service';
import { Game } from '@common/game';
import { Subscription } from 'rxjs';

@Component({
    selector: 'app-admin-page',
    templateUrl: './admin-page.component.html',
    styleUrls: ['./admin-page.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule],
})
export class AdminPageComponent implements OnInit, OnDestroy {
    private readonly gameService = inject(GameService);
    private readonly router = inject(Router);
    private readonly adminSocketService = inject(AdminSocketService);
    private readonly gridUtilsService = inject(GridUtilsService);

    gameList: Game[] = [];
    length: number = 0;
    private gamesUpdatedSubscription?: Subscription;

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
                alert('Impossible de charger la liste des jeux. Verifie ta connexion et reessaie.');
            },
        });
    }

    createGrid(game: Game): number[] {
        return this.gridUtilsService.createGrid(game);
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
                alert('Impossible de modifier la visibilite du jeu. Verifie ta connexion et reessaie.');
            },
        });
    }

    deleteGame(game: Game): void {
        const confirmation = confirm(`Etes-vous sur de vouloir supprimer le jeu "${game.name}" ?`);
        if (confirmation) {
            this.gameService.deleteGame(game).subscribe({
                next: () => {
                    this.gameList = this.gameList.filter(g => g._id !== game._id);
                    this.length = this.gameList.length;
                },
                error: (error) => {
                    if (error?.status === NOT_FOUND) {
                        alert('Jeu introuvable. Rafraichis la liste et reessaie.');
                        return;
                    }
                    if (error?.status === CONFLICT) {
                        alert('Suppression impossible: le jeu est en cours d\'utilisation.');
                        return;
                    }
                    alert('Impossible de supprimer le jeu. Verifie ta connexion et reessaie.');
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
