import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { Game } from '@common/game';
import { JoinableGame, JoinableGameAvailability } from '@common/joinable-game';
import { environment } from 'src/environments/environment';

describe('JoinableGameService', () => {
    let service: JoinableGameService;
    let httpMock: HttpTestingController;
    const baseUrl = environment.serverUrl;

    const game: Game = {
        _id: 'game-1',
        name: 'Test Game',
        description: 'desc',
        size: 10,
        mode: 1,
        grid: [],
        listIndex: 0,
        isHidden: false,
        lastModified: new Date(),
        objects: {
            spawn: [],
            attackSanctuaries: [],
            healthSanctuaries: [],
        },
        previewImage: '',
    };

    const joinableGame: JoinableGame = {
        _id: 'join-1',
        game,
        roomId: 'room-1',
        playerSocketIds: [],
        characterCreationSocketIds: [],
        selectedAvatars: [],
        reservedAvatars: [],
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                JoinableGameService,
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        service = TestBed.inject(JoinableGameService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('getAllJoinableGames should be a get method', () => {
        service.getAllJoinableGames().subscribe((games) => {
            expect(games).toEqual([joinableGame]);
        });

        const req = httpMock.expectOne(`${baseUrl}/joinable-games`);
        expect(req.request.method).toBe('GET');
    });

    it('getJoinableGame should be a get method and be by id', () => {
        service.getJoinableGame('join-1').subscribe((gameResult) => {
            expect(gameResult).toEqual(joinableGame);
        });

        const req = httpMock.expectOne(`${baseUrl}/joinable-games/join-1`);
        expect(req.request.method).toBe('GET');
    });

    it('getJoinableGameAvailability should be a getmethod  with query parameter when provided', () => {
        const availability: JoinableGameAvailability = { available: true, joinableGame };

        service.getJoinableGameAvailability('join-1', 'socket-1').subscribe((result) => {
            expect(result).toEqual(availability);
        });

        const req = httpMock.expectOne(`${baseUrl}/joinable-games/join-1/status?playerSocketId=socket-1`);
        expect(req.request.method).toBe('GET');
    });

    it('getJoinableGameAvailability should be a get method without query parameter when not there', () => {
        const availability: JoinableGameAvailability = { available: false, reason: 'closed' };

        service.getJoinableGameAvailability('join-2').subscribe((result) => {
            expect(result).toEqual(availability);
        });

        const req = httpMock.expectOne(`${baseUrl}/joinable-games/join-2/status`);
        expect(req.request.method).toBe('GET');
    });

    it('createJoinableGame should be a psot method', () => {
        service.createJoinableGame({ game }).subscribe((result) => {
            expect(result).toEqual(joinableGame);
        });

        const req = httpMock.expectOne(`${baseUrl}/joinable-games`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ game });
    });

    it('joinJoinableGame should be a post method with socket and avatar', () => {
        service.joinJoinableGame('join-1', 'socket-1', 'avatar.png').subscribe((result) => {
            expect(result).toEqual(joinableGame);
        });

        const req = httpMock.expectOne(`${baseUrl}/joinable-games/join-1`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ playerSocketId: 'socket-1', selectedAvatar: 'avatar.png' });
    });

    it('deleteJoinableGame should be a delete method', () => {
        service.deleteJoinableGame('join-1').subscribe();

        const req = httpMock.expectOne(`${baseUrl}/joinable-games/join-1`);
        expect(req.request.method).toBe('DELETE');
    });
});
