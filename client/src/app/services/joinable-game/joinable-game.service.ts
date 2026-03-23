import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { JoinableGame, JoinableGameAvailability } from '@common/joinable-game';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';

@Injectable({
    providedIn: 'root',
})
export class JoinableGameService {
    private readonly http = inject(HttpClient);
    readonly baseUrl = environment.serverUrl;

    getAllJoinableGames(): Observable<JoinableGame[]> {
        return this.http.get<JoinableGame[]>(`${this.baseUrl}/joinable-games`);
    }

    getJoinableGame(id: string): Observable<JoinableGame> {
        return this.http.get<JoinableGame>(`${this.baseUrl}/joinable-games/${id}`);
    }

    getJoinableGameAvailability(id: string, playerSocketId?: string): Observable<JoinableGameAvailability> {
        const query = playerSocketId ? `?playerSocketId=${encodeURIComponent(playerSocketId)}` : '';
        return this.http.get<JoinableGameAvailability>(`${this.baseUrl}/joinable-games/${id}/status${query}`);
    }

    createJoinableGame(joinableGameData: Partial<JoinableGame>): Observable<JoinableGame> {
        return this.http.post<JoinableGame>(`${this.baseUrl}/joinable-games`, joinableGameData);
    }

    joinJoinableGame(id: string, playerSocketId: string, selectedAvatar: string): Observable<JoinableGame> {
        return this.http.post<JoinableGame>(`${this.baseUrl}/joinable-games/${id}`, { playerSocketId, selectedAvatar });
    }

    deleteJoinableGame(id: string): Observable<void> {
        return this.http.delete<void>(`${this.baseUrl}/joinable-games/${id}`);
    }
}
