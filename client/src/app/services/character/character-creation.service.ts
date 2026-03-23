import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AppRoutePath, toRouteLink } from '@app/constants/navigation.constants';
import { Character } from '@common/character';
import { Game } from '@common/game';
import { JoinableGame } from '@common/joinable-game';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';

@Injectable({
    providedIn: 'root',
})
export class CharacterCreationService {
    private readonly router = inject(Router);
    private readonly http = inject(HttpClient);
    private readonly baseUrl = environment.serverUrl;

    game: Game | undefined;
    joinableGame: JoinableGame | undefined;
    previousPage: AppRoutePath.JoinGame | AppRoutePath.GameCreation;

    navigateBack(): void {
        void this.router.navigate([toRouteLink(this.previousPage)]);
    }

    getAllCharacters(): Observable<Character[]> {
        return this.http.get<Character[]>(`${this.baseUrl}/characters`);
    }

    createCharacter(characterData: Partial<Character>): Observable<Character> {
        return this.http.post<Character>(`${this.baseUrl}/characters`, characterData);
    }

    deleteCharacter(character: Character): Observable<void> {
        return this.http.delete<void>(`${this.baseUrl}/characters/${character}`);
    }
}
