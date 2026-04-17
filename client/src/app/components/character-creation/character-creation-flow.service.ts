import { Injectable, inject } from '@angular/core';
import { AppRoutePath } from '@app/constants/navigation.constants';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { Character } from '@common/character';
import { JoinableGame } from '@common/joinable-game';
import { map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import { CharacterCreationErrorMessage, resolveJoinUnavailableMessage } from './character-creation.constants';

interface CharacterCreationFlowParams {
    character: Character;
    selectedAvatar: string;
}

interface CharacterCreationFlowSuccess {
    joinableGame: JoinableGame;
    organizer: boolean;
    kind: 'success';
}

interface CharacterCreationFlowJoinUnavailable {
    kind: 'join-unavailable';
    message: string;
}

export type CharacterCreationFlowResult = CharacterCreationFlowSuccess | CharacterCreationFlowJoinUnavailable;

@Injectable({ providedIn: 'root' })
export class CharacterCreationFlowService {
    private readonly characterCreationService = inject(CharacterCreationService);
    private readonly joinableGameService = inject(JoinableGameService);
    private readonly joinSocketService = inject(JoinSocketService);

    createCharacterFlow(params: CharacterCreationFlowParams): Observable<CharacterCreationFlowResult> {
        if (this.characterCreationService.previousPage === AppRoutePath.GameCreation) {
            return this.createOrganizerFlow(params.character, params.selectedAvatar);
        }

        return this.createJoinerFlow(params.selectedAvatar);
    }

    private createOrganizerFlow(character: Character, selectedAvatar: string): Observable<CharacterCreationFlowResult> {
        const socketId = this.joinSocketService.getSocketId();
        const joinableGameData: Partial<JoinableGame> = {
            game: this.characterCreationService.game,
            playerSocketIds: socketId ? [socketId] : [],
            selectedAvatars: socketId ? [{ avatar: selectedAvatar, socketId }] : [],
        };

        return this.characterCreationService.createCharacter(character).pipe(
            switchMap(() => this.joinableGameService.createJoinableGame(joinableGameData)),
            tap((joinableGame) => this.joinSocketService.joinRoom(joinableGame)),
            map((joinableGame) => ({
                joinableGame,
                organizer: true,
                kind: 'success',
            }) as const),
        );
    }

    private createJoinerFlow(selectedAvatar: string): Observable<CharacterCreationFlowResult> {
        const joinableGame = this.characterCreationService.joinableGame;
        if (!joinableGame?._id) {
            return throwError(() => new Error(CharacterCreationErrorMessage.MissingJoinableGame));
        }

        const playerSocketId = this.joinSocketService.getSocketId();
        if (!playerSocketId) {
            return throwError(() => new Error(CharacterCreationErrorMessage.MissingPlayerSocket));
        }

        return this.joinableGameService.getJoinableGameAvailability(joinableGame._id, playerSocketId).pipe(
            switchMap((availability) => {
                if (!availability.available) {
                    return of({
                        kind: 'join-unavailable',
                        message: resolveJoinUnavailableMessage(availability.reason),
                    } as const);
                }

                const availableJoinableGame = availability.joinableGame;
                if (!availableJoinableGame?._id) {
                    return throwError(() => new Error(CharacterCreationErrorMessage.MissingJoinableGame));
                }

                return this.joinableGameService.joinJoinableGame(availableJoinableGame._id, playerSocketId, selectedAvatar).pipe(
                    tap((updatedJoinableGame) => {
                        this.characterCreationService.joinableGame = updatedJoinableGame;
                        this.joinSocketService.joinRoom(updatedJoinableGame);
                    }),
                    map((updatedJoinableGame) => ({
                        joinableGame: updatedJoinableGame,
                        organizer: false,
                        kind: 'success',
                    }) as const),
                );
            }),
        );
    }
}
