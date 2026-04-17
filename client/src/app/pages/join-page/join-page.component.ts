import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { CharacterCreationComponent } from '@app/components/character-creation/character-creation.component';
import { AppRoutePath } from '@app/constants/navigation.constants';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { getSizeLabel } from '@app/utils/game-size-label.util';
import { JoinableGame } from '@common/joinable-game';
import { getJoinableGameMaxPlayers, getJoinableGamePlayerCount, isJoinableGameFull } from '@common/joinable-game.utils';

@Component({
  selector: 'app-join-page',
  imports: [CommonModule, CharacterCreationComponent, RouterLink],
  templateUrl: './join-page.component.html',
  styleUrl: './join-page.component.scss',
})
export class JoinPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly characterCreationService = inject(CharacterCreationService);
  private readonly joinableGameService = inject(JoinableGameService);
  private readonly joinSocketService = inject(JoinSocketService);
  readonly joinableGames = signal<JoinableGame[]>([]);
  readonly showCreateCharacterForm = signal(false);

  ngOnInit(): void {
    this.loadJoinableGames();
    this.joinSocketService
      .onJoinableGamesUpdated()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadJoinableGames());
  }

  getSizeLabel(size: number): string {
    return getSizeLabel(size);
  }

  maxPlayersForGame(joinableGame: JoinableGame): number {
    return getJoinableGameMaxPlayers(joinableGame);
  }

  currentPlayersForGame(joinableGame: JoinableGame): number {
    return getJoinableGamePlayerCount(joinableGame);
  }

  proceedToCharacterCreation(joinableGame: JoinableGame): void {
    this.joinSocketService.joinCharacterCreation(joinableGame);
    this.characterCreationService.previousPage = AppRoutePath.JoinGame;
    this.characterCreationService.game = undefined;
    this.characterCreationService.joinableGame = joinableGame;
    this.showCreateCharacterForm.set(true);
  }

  navigateBack(): void {
    this.showCreateCharacterForm.set(false);
  }

  loadJoinableGames(): void {
    this.joinableGameService
      .getAllJoinableGames()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (joinableGames) => {
          const filteredGames = joinableGames.filter((game) => !isJoinableGameFull(game));
          this.joinableGames.set([...filteredGames].reverse());
        },
      });
  }
}

