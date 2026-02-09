import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Game } from '@common/game';
import { map, Observable } from 'rxjs';
import { environment } from 'src/environments/environment';


@Injectable({
    providedIn: 'root',
})

export class GameService {
    private readonly baseUrl: string = environment.serverUrl;

    constructor(private readonly http: HttpClient,
    ) {}

    getAllGames(): Observable<Game[]> {
        return this.http.get<Game[]>(`${this.baseUrl}/games`);
    }

    getVisibleGames(): Observable<Game[]> {
        return this.http.get<Game[]>(`${this.baseUrl}/games`).pipe(
            map(games => games.filter(game => !game.isHidden)));
    }

    changeVisibility(game: Game): Observable<Game> {
        return this.http.patch<Game>(`${this.baseUrl}/games/${game._id}/visibility`,
            { isHidden: !game.isHidden },
        );
    }

    deleteGame(game: Game): Observable<void> {
        return this.http.delete<void>(`${this.baseUrl}/games/${game._id}`);
    }

    createGame(gameData: Partial<Game>): Observable<Game> {
        return this.http.post<Game>(`${this.baseUrl}/games`, gameData);
    }

    updateGame(gameId: string, gameData: Partial<Game>): Observable<Game> {
        return this.http.put<Game>(`${this.baseUrl}/games/${gameId}`, gameData);
    }
}
