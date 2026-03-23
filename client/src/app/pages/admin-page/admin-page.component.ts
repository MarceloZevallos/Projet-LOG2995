import { CommonModule } from '@angular/common';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { Component, DestroyRef, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ModeId } from '@app/constants/board.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import { ToastComponent } from '@app/components/toast/toast.component';
import { SizeLabelPipe } from '@app/pipes/size-label.pipe';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { AdminSocketService } from '@app/services/socket/admin-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { Game } from '@common/game';

@Component({
    selector: 'app-admin-page',
    templateUrl: './admin-page.component.html',
    styleUrls: ['./admin-page.component.scss'],
    standalone: true,
    imports: [CommonModule, SizeLabelPipe, ToastComponent],
})
export class AdminPageComponent implements OnInit, OnDestroy {
    private readonly destroyRef = inject(DestroyRef);
    private readonly gameService = inject(GameService);
    private readonly router = inject(Router);
    private readonly adminSocketService = inject(AdminSocketService);
    private readonly editService = inject(EditBoardService);
    private readonly notificationService = inject(NotificationService);

    readonly modeId = ModeId;
    readonly gameList = signal<Game[]>([]);
    readonly length = signal<number>(0);
    readonly pendingDeletionKey = signal<string | null>(null);

    ngOnInit(): void {
        this.loadGames();
        this.adminSocketService
            .onGamesUpdated()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.loadGames());
    }

    ngOnDestroy(): void {
        this.adminSocketService.disconnect();
    }

    private loadGames(): void {
        this.gameService.getAllGames().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (games: Game[]) => {
                this.gameList.set(games || []);
                this.length.set(games?.length || 0);
            },
            error: () => {
                this.notificationService.showError('Impossible de charger la liste des jeux.');
            },
        });
    }

    enterEditionMode(_id: string | undefined): void {
        if (_id) this.editService.boardId = _id;
        void this.router.navigate([APP_ROUTE_LINKS.editor]);
    }

    changeVisibility(game: Game): void {
        this.gameService.changeVisibility(game).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (updatedGame: Game) => {
                if (updatedGame) {
                    const updatedList = this.gameList().map((g) =>
                        g._id === game._id ? { ...g, isHidden: updatedGame.isHidden } : g,
                    );
                    this.gameList.set(updatedList);
                }
            },
            error: () => {
                this.notificationService.showError('Impossible de modifier la visibilité du jeu. Vérifie ta connexion et réessaie.');
            },
        });
    }

    deleteGame(game: Game): void {
        this.pendingDeletionKey.set(null);

        this.gameService.deleteGame(game).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: () => {
                const updatedList = this.gameList().filter((currentGame) => currentGame._id !== game._id);
                this.gameList.set(updatedList);
                this.length.set(updatedList.length);
            },
            error: (error: HttpErrorResponse) => {
                if (error?.status === HttpStatusCode.NotFound) {
                    this.notificationService.showError('Jeu introuvable. Rafraîchis la liste et réessaie.');
                    return;
                }
                if (error?.status === HttpStatusCode.Conflict) {
                    this.notificationService.showError("Suppression impossible: le jeu est en cours d'utilisation.");
                    return;
                }
                this.notificationService.showError('Impossible de supprimer le jeu. Vérifie ta connexion et réessaie.');
            },
        });
    }

    requestDeleteGame(game: Game): void {
        this.pendingDeletionKey.set(this.getDeletionKey(game));
    }

    cancelDeleteGame(): void {
        this.pendingDeletionKey.set(null);
    }

    isDeleteConfirmationOpen(game: Game): boolean {
        return this.pendingDeletionKey() === this.getDeletionKey(game);
    }

    openCreateGameForm(): void {
        void this.router.navigate([APP_ROUTE_LINKS.boardCreation]);
    }

    goToHome(): void {
        void this.router.navigate([APP_ROUTE_LINKS.home]);
    }

    private getDeletionKey(game: Game): string {
        return game._id ?? `${game.name}-${game.listIndex}`;
    }
}
