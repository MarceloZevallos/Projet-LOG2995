import { Injectable, inject } from '@angular/core';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { JoinableGame, JoinableGameAvatarState } from '@common/joinable-game';
import { Observable, map, switchMap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class CharacterCreationLobbyAvatarService {
    private readonly characterCreationService = inject(CharacterCreationService);
    private readonly joinableGameService = inject(JoinableGameService);
    private readonly joinSocketService = inject(JoinSocketService);

    initializeJoinSession(joinableGame: JoinableGame): void {
        this.joinSocketService.joinCharacterCreation(joinableGame);
    }

    observeAvatarUpdates(): Observable<JoinableGameAvatarState> {
        return this.joinSocketService.onAvatarsUpdated();
    }

    observeJoinableGameAvatarUpdates(joinableGameId: string): Observable<JoinableGameAvatarState> {
        return this.joinSocketService.onJoinableGamesUpdated().pipe(
            switchMap(() => this.joinableGameService.getJoinableGame(joinableGameId)),
            map((updatedJoinableGame) => {
                this.characterCreationService.joinableGame = updatedJoinableGame;
                return {
                    selectedAvatars: updatedJoinableGame.selectedAvatars ?? [],
                    reservedAvatars: updatedJoinableGame.reservedAvatars ?? [],
                };
            }),
        );
    }

    updateSelectedAvatar(selectedAvatar: string): void {
        const joinableGameId = this.characterCreationService.joinableGame?._id;
        if (!joinableGameId || !selectedAvatar) {
            return;
        }

        this.joinSocketService.updateSelectedAvatars(joinableGameId, selectedAvatar);
    }
}
