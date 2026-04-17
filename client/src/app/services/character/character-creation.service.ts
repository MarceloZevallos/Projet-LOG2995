import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AppRoutePath } from '@app/constants/navigation.constants';
import { Character } from '@common/character';
import { Game } from '@common/game';
import { JoinableGame } from '@common/joinable-game';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';

@Injectable({
    providedIn: 'root',
})
export class CharacterCreationService {
    private readonly http = inject(HttpClient);
    private readonly baseUrl = environment.serverUrl;

    game: Game | undefined;
    joinableGame: JoinableGame | undefined;
    previousPage: AppRoutePath.JoinGame | AppRoutePath.GameCreation;

    createCharacter(characterData: Partial<Character>): Observable<Character> {
        return this.http.post<Character>(`${this.baseUrl}/characters`, characterData);
    }
}
