import { CommonModule } from '@angular/common';
import { HttpStatusCode } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GAME_SIZES } from '@app/interfaces/game-config';
import { AdminSocketService } from '@app/services/admin-socket.service';
import { EditBoardService } from '@app/services/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { GridUtilsService } from '@app/services/game/grid/grid-utils.service';
import { Game } from '@common/game';
import { Subscription } from 'rxjs';


@Component({
    selector: 'app-admin-page',
    templateUrl: './admin-page.component.html',
    styleUrls: ['./admin-page.component.scss'],
    standalone: true,
    imports: [CommonModule],
})
export class AdminPageComponent implements OnInit, OnDestroy {
    private readonly gameService = inject(GameService);
    private readonly router = inject(Router);
    private readonly adminSocketService = inject(AdminSocketService);
    private readonly gridUtilsService = inject(GridUtilsService);
    editService = inject(EditBoardService);

    gameList = signal<Game[]>([]);
    length = signal<number>(0);
    private gamesUpdatedSubscription?: Subscription;

    ngOnInit(): void {
        this.loadGames();
        this.gamesUpdatedSubscription = this.adminSocketService.onGamesUpdated().subscribe(() => this.loadGames());
    }

    ngOnDestroy(): void {
        if (this.gamesUpdatedSubscription) {
            this.gamesUpdatedSubscription.unsubscribe();
        }
        this.adminSocketService.disconnect();
    }

    loadGames(): void {
        this.gameService.getAllGames().subscribe({
            next: (games) => {
                this.gameList.set(games || []);
                this.length.set(games?.length || 0);
            },
            error: () => {
                alert('Impossible de charger la liste des jeux. Verifie ta connexion et reessaie.');
            },
        });
    }

    createGrid(game: Game): number[] {
        return this.gridUtilsService.createGrid(game);
    }

    getSizeLabel(size: number): string {
        if (size === GAME_SIZES.small.gridSize) {
            return GAME_SIZES.small.name;
        } else if (size === GAME_SIZES.medium.gridSize) {
            return GAME_SIZES.medium.name;
        } else if (size === GAME_SIZES.large.gridSize) {
            return GAME_SIZES.large.name;
        }
        alert('Taille de jeu inconnue: ');
        return 'Inconnue';
    }

    enterEditionMode(_id: string | undefined): void {
        if (_id) this.editService.boardId = _id;
        this.router.navigate([`/editor`]);
    }

    changeVisibility(game: Game): void {
        this.gameService.changeVisibility(game).subscribe({
            next: (updatedGame) => {
                if (updatedGame) {
                    game.isHidden = updatedGame.isHidden;
                    const updatedList = this.gameList().map((g) =>
                        g._id === game._id ? { ...g, isHidden: updatedGame.isHidden } : g,
                    );
                    this.gameList.set(updatedList);
                }
            },
            error: () => {
                alert('Impossible de modifier la visibilite du jeu. Verifie ta connexion et reessaie.');
            },
        });
    }

    deleteGame(game: Game): void {
        const confirmation = confirm('Etes-vous sur de vouloir supprimer le jeu "' + game.name + '" ?');
        if (!confirmation) return;

        this.gameService.deleteGame(game).subscribe({
            next: () => {
                const updatedList = this.gameList().filter((g) => g._id !== game._id);
                this.gameList.set(updatedList);
                this.length.set(updatedList.length);
            },
            error: (error) => {
                if (error?.status === HttpStatusCode.NotFound) {
                    alert('Jeu introuvable. Rafraichis la liste et reessaie.');
                    return;
                }
                if (error?.status === HttpStatusCode.Conflict) {
                    alert("Suppression impossible: le jeu est en cours d'utilisation.");
                    return;
                }
                alert('Impossible de supprimer le jeu. Verifie ta connexion et reessaie.');
            },
        });
    }

    openCreateGameForm(): void {
        this.router.navigate(['/board-creation']);
    }

    goToHome(): void {
        this.router.navigate(['/home']);
    }
}