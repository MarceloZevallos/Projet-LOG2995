import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CharacterCreationComponent } from '@app/components/character-creation/character-creation.component';
import { ModeId } from '@app/constants/board.constants';
import { APP_ROUTE_LINKS, AppRoutePath } from '@app/constants/navigation.constants';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { GameService } from '@app/services/game/game.service';
import { AdminSocketService } from '@app/services/socket/admin-socket.service';
import { getSizeLabel } from '@app/utils';
import { Game } from '@common/game';

@Component({
    selector: 'app-game-creation-page',
    templateUrl: './game-creation-page.component.html',
    styleUrls: ['./game-creation-page.component.scss'],
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, RouterLink, CharacterCreationComponent],
})
export class GameCreationPageComponent implements OnInit, OnDestroy {
    private readonly gameService = inject(GameService);
    private readonly characterCreationService = inject(CharacterCreationService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly socketService = inject(AdminSocketService);
    readonly modeId = ModeId;
    readonly routeLinks = APP_ROUTE_LINKS;
    readonly showCreateCharacterForm = signal(false);
    readonly gameList = signal<Game[]>([]);

    ngOnInit(): void {
        this.loadGames();
        this.socketService
            .onGamesUpdated()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.loadGames());
    }

    ngOnDestroy(): void {
        this.socketService.disconnect();
    }

    private loadGames(): void {
        this.gameService
            .getVisibleGames()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (games: Game[]) => this.gameList.set(games || []),
                error: () => this.gameList.set([]),
            });
    }

    getSizeLabel(size: number): string {
        return getSizeLabel(size);
    }

    proceedToCharacterCreation(game: Game): void {
        this.characterCreationService.previousPage = AppRoutePath.GameCreation;
        this.characterCreationService.game = game;
        this.characterCreationService.joinableGame = undefined;
        this.showCreateCharacterForm.set(true);
    }

    navigateBack(): void {
        this.showCreateCharacterForm.set(false);
    }
}
