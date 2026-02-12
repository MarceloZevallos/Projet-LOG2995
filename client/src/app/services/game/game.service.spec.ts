import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';
import { environment } from 'src/environments/environment';

describe('GameService', () => {
    let service: GameService;
    let httpMock: HttpTestingController;
    const baseUrl = environment.serverUrl;

    const mockGame: Game = {
        _id: '1',
        name: 'Test Game',
        size: 10,
        description: 'Test description',
        isHidden: false,
        previewImage: '',
        grid: [],
        mode: 1,
        listIndex: 0,
        lastModified: new Date(),
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                GameService,
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        service = TestBed.inject(GameService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should call GET to retrieve all games', () => {
        const mockGames = [mockGame];

        service.getAllGames().subscribe((games) => {
            expect(games).toEqual(mockGames);
        });

        const req = httpMock.expectOne(`${baseUrl}/games`);
        expect(req.request.method).toBe('GET');
        req.flush(mockGames);
    });

    it('should call PATCH to change game visibility', () => {
        const updatedGame = { ...mockGame, isHidden: true };

        service.changeVisibility(mockGame).subscribe((game) => {
            expect(game).toEqual(updatedGame);
        });

        const req = httpMock.expectOne(`${baseUrl}/games/${mockGame._id}/visibility`);
        expect(req.request.method).toBe('PATCH');
        expect(req.request.body).toEqual({ isHidden: true });
        req.flush(updatedGame);
    });

    it('should call DELETE to remove a game', () => {
        service.deleteGame(mockGame).subscribe();

        const req = httpMock.expectOne(`${baseUrl}/games/${mockGame._id}`);
        expect(req.request.method).toBe('DELETE');
        req.flush(null);
    });

    it('should call POST to create a game', () => {
        const gameData = { name: 'New Game', size: 10 };

        service.createGame(gameData).subscribe((game) => {
            expect(game).toEqual(mockGame);
        });

        const req = httpMock.expectOne(`${baseUrl}/games`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(gameData);
        req.flush(mockGame);
    });

    it('should call PUT to update a game', () => {
        const gameData = { name: 'Updated Game' };
        const updatedGame = { ...mockGame, name: 'Updated Game' };
        const gameId = mockGame._id || '1';

        service.updateGame(gameId, gameData).subscribe((game) => {
            expect(game).toEqual(updatedGame);
        });

        const req = httpMock.expectOne(`${baseUrl}/games/${gameId}`);
        expect(req.request.method).toBe('PUT');
        expect(req.request.body).toEqual(gameData);
        req.flush(updatedGame);
    });
});
