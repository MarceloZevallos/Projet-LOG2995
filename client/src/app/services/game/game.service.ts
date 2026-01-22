import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export type InvalidReason = { code: string; detail?: string };
export type GameInvalidResponse = { message: string; reasons: InvalidReason[] };

export type GameSaveRequest = {
    id?: string;
    name: string;
    description: string;
    grid: number[][];
    walls: { row: number; col: number }[];
    startPoints: unknown[];
};

@Injectable({ providedIn: 'root' })
export class GameService {
    private readonly baseUrl = '/api/games';

    constructor(private readonly http: HttpClient) {}

    createGame(payload: GameSaveRequest): Observable<HttpResponse<unknown>> {
        return this.http.post<unknown>(this.baseUrl, payload, { observe: 'response' });
    }

    updateGame(id: string, payload: GameSaveRequest): Observable<HttpResponse<unknown>> {
        return this.http.put<unknown>(`${this.baseUrl}/${id}`, payload, { observe: 'response' });
    }
}