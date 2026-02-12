import { HttpStatusCode } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { GAME_SIZES } from '@app/interfaces/game-config';
import { AdminPageComponent } from '@app/pages/admin-page/admin-page.component';
import { AdminSocketService } from '@app/services/admin-socket.service';
import { EditBoardService } from '@app/services/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';
import { of, Subject, throwError } from 'rxjs';
import SpyObj = jasmine.SpyObj;

const routes: Routes = [];

describe('AdminPageComponent', () => {
    let component: AdminPageComponent;
    let fixture: ComponentFixture<AdminPageComponent>;
    let gameServiceSpy: SpyObj<GameService>;
    let adminSocketServiceSpy: SpyObj<AdminSocketService>;
    let editServiceSpy: SpyObj<EditBoardService>;
    let routerSpy: SpyObj<Router>;

    const mockGames: Game[] = [
        {
            _id: '1',
            name: 'Test Game 1',
            size: GAME_SIZES.small.gridSize,
            description: 'Test description',
            isHidden: false,
            previewImage: '',
            grid: [],
            mode: 0,
            listIndex: 0,
            lastModified: new Date(),
        },
        {
            _id: '2',
            name: 'Test Game 2',
            size: GAME_SIZES.medium.gridSize,
            description: 'Another test',
            isHidden: true,
            previewImage: '',
            grid: [],
            mode: 0,
            listIndex: 1,
            lastModified: new Date(),
        },
    ];

    beforeEach(async () => {
        gameServiceSpy = jasmine.createSpyObj('GameService', ['getAllGames', 'changeVisibility', 'deleteGame']);
        adminSocketServiceSpy = jasmine.createSpyObj('AdminSocketService', ['onGamesUpdated', 'disconnect']);
        editServiceSpy = jasmine.createSpyObj('EditBoardService', ['getBoard']);
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);

        gameServiceSpy.getAllGames.and.returnValue(of(mockGames));
        adminSocketServiceSpy.onGamesUpdated.and.returnValue(of());

        await TestBed.configureTestingModule({
            imports: [AdminPageComponent],
            providers: [
                {
                    provide: GameService,
                    useValue: gameServiceSpy,
                },
                {
                    provide: AdminSocketService,
                    useValue: adminSocketServiceSpy,
                },
                {
                    provide: Router,
                    useValue: routerSpy,
                },
                {
                    provide: EditBoardService,
                    useValue: editServiceSpy,
                },
                provideHttpClientTesting(),
                provideRouter(routes),
            ],
        }).compileComponents();
    });

    beforeEach(() => {
        fixture = TestBed.createComponent(AdminPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should call getAllGames when calling loadGames', () => {
        component.loadGames();
        expect(gameServiceSpy.getAllGames).toHaveBeenCalled();
    });

    it('should fill gameList when loadGames returns valid games', () => {
        component.loadGames();
        expect(component.gameList()).toEqual(mockGames);
        expect(component.length()).toBe(mockGames.length);
    });

    it('should navigate to editor when calling enterEditionMode', () => {
        component.enterEditionMode(editServiceSpy.boardId);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/editor']);
    });

    it('should call changeVisibility when changing game visibility', () => {
        const updatedGame = { ...mockGames[0], isHidden: true };
        gameServiceSpy.changeVisibility.and.returnValue(of(updatedGame));

        component.changeVisibility(mockGames[0]);
        expect(gameServiceSpy.changeVisibility).toHaveBeenCalledWith(mockGames[0]);
    });

    it('should update game visibility when changeVisibility returns a valid response', () => {
        const game = { ...mockGames[0] };
        const updatedGame = { ...game, isHidden: true };
        gameServiceSpy.changeVisibility.and.returnValue(of(updatedGame));

        component.changeVisibility(game);
        expect(game.isHidden).toBe(true);
    });

    it('should handle changeVisibility that returns an error', () => {
        gameServiceSpy.changeVisibility.and.returnValue(throwError(() => new Error('test')));
        const game = { ...mockGames[0] };
        const originalVisibility = game.isHidden;

        component.changeVisibility(game);
        expect(game.isHidden).toBe(originalVisibility);
    });

    it('should call deleteGame when user confirms deletion', () => {
        spyOn(window, 'confirm').and.returnValue(true);
        gameServiceSpy.deleteGame.and.returnValue(of(undefined));

        component.deleteGame(mockGames[0]);
        expect(gameServiceSpy.deleteGame).toHaveBeenCalledWith(mockGames[0]);
    });

    it('should not call deleteGame when user cancels deletion', () => {
        spyOn(window, 'confirm').and.returnValue(false);

        component.deleteGame(mockGames[0]);
        expect(gameServiceSpy.deleteGame).not.toHaveBeenCalled();
    });

    it('should handle deleteGame that returns an error', () => {
        spyOn(window, 'confirm').and.returnValue(true);
        gameServiceSpy.deleteGame.and.returnValue(throwError(() => new Error('test')));
        component.gameList.set([...mockGames]);
        const originalLength = component.gameList().length;

        component.deleteGame(mockGames[0]);
        expect(component.gameList().length).toBe(originalLength);
    });

    it('should navigate to game creation page when calling openCreateGameForm', () => {
        component.openCreateGameForm();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/board-creation']);
    });

    it('should navigate to home when calling goToHome', () => {
        component.goToHome();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/home']);
    });

    it('should handle loadGames error', () => {
        spyOn(window, 'alert');
        gameServiceSpy.getAllGames.and.returnValue(throwError(() => new Error('test')));

        component.loadGames();
        expect(window.alert).toHaveBeenCalledWith('Impossible de charger la liste des jeux.');
    });

    it('should set empty array when loadGames returns empty array', () => {
        gameServiceSpy.getAllGames.and.returnValue(of([]));

        component.loadGames();
        expect(component.gameList()).toEqual([]);
        expect(component.length()).toBe(0);
    });

    it('should create grid when calling createGrid', () => {
        const grid = component.createGrid(mockGames[0]);
        expect(grid).toBeDefined();
    });

    it('should return "Petit" for size 10', () => {
        const label = component.getSizeLabel(GAME_SIZES.small.gridSize);
        expect(label).toBe('Petit');
    });

    it('should return "Moyen" for size 15', () => {
        const label = component.getSizeLabel(GAME_SIZES.medium.gridSize);
        expect(label).toBe('Moyen');
    });

    it('should return "Grand" for size 20', () => {
        const label = component.getSizeLabel(GAME_SIZES.large.gridSize);
        expect(label).toBe('Grand');
    });

    it('should return "Inconnue" and alert for unknown size', () => {
        const UNKNOWN_SIZE = 999;
        spyOn(window, 'alert');
        const label = component.getSizeLabel(UNKNOWN_SIZE);
        expect(label).toBe('Inconnue');
        expect(window.alert).toHaveBeenCalledWith('Taille de jeu inconnue: ');
    });

    it('should set boardId and navigate to editor when enterEditionMode is called with valid id', () => {
        const testId = '123';
        component.enterEditionMode(testId);
        expect(editServiceSpy.boardId).toBe(testId);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/editor']);
    });

    it('should not set boardId when enterEditionMode is called with undefined', () => {
        const originalBoardId = editServiceSpy.boardId;
        component.enterEditionMode(undefined);
        expect(editServiceSpy.boardId).toBe(originalBoardId);
    });

    it('should handle changeVisibility error and show alert', () => {
        spyOn(window, 'alert');
        gameServiceSpy.changeVisibility.and.returnValue(throwError(() => new Error('test')));

        component.changeVisibility(mockGames[0]);
        expect(window.alert).toHaveBeenCalledWith('Impossible de modifier la visibilite du jeu. Verifie ta connexion et reessaie.');
    });

    it('should remove game from list when deleteGame succeeds', () => {
        spyOn(window, 'confirm').and.returnValue(true);
        gameServiceSpy.deleteGame.and.returnValue(of(undefined));
        component.gameList.set([...mockGames]);

        component.deleteGame(mockGames[0]);
        expect(component.gameList().length).toBe(mockGames.length - 1);
        expect(component.length()).toBe(mockGames.length - 1);
    });

    it('should handle deleteGame NotFound error', () => {
        spyOn(window, 'confirm').and.returnValue(true);
        spyOn(window, 'alert');
        gameServiceSpy.deleteGame.and.returnValue(throwError(() => ({ status: HttpStatusCode.NotFound })));

        component.deleteGame(mockGames[0]);
        expect(window.alert).toHaveBeenCalledWith('Jeu introuvable. Rafraichis la liste et reessaie.');
    });

    it('should handle deleteGame Conflict error', () => {
        spyOn(window, 'confirm').and.returnValue(true);
        spyOn(window, 'alert');
        gameServiceSpy.deleteGame.and.returnValue(throwError(() => ({ status: HttpStatusCode.Conflict })));

        component.deleteGame(mockGames[0]);
        expect(window.alert).toHaveBeenCalledWith("Suppression impossible: le jeu est en cours d'utilisation.");
    });

    it('should handle deleteGame generic error', () => {
        spyOn(window, 'confirm').and.returnValue(true);
        spyOn(window, 'alert');
        gameServiceSpy.deleteGame.and.returnValue(throwError(() => ({ status: HttpStatusCode.InternalServerError })));

        component.deleteGame(mockGames[0]);
        expect(window.alert).toHaveBeenCalledWith('Impossible de supprimer le jeu. Verifie ta connexion et reessaie.');
    });

    it('should subscribe to gamesUpdated on init', () => {
        expect(adminSocketServiceSpy.onGamesUpdated).toHaveBeenCalled();
    });

    it('should reload games when gamesUpdated event is triggered', () => {
        const gamesUpdatedSubject = new Subject<void>();
        adminSocketServiceSpy.onGamesUpdated.and.returnValue(gamesUpdatedSubject.asObservable());

        const loadGamesSpy = spyOn(component, 'loadGames');
        component.ngOnInit();

        gamesUpdatedSubject.next();

        expect(loadGamesSpy).toHaveBeenCalledTimes(2);
    });

    it('should unsubscribe from gamesUpdated on destroy', () => {
        component.ngOnInit();
        const subscription = component['gamesUpdatedSubscription'];
        if (subscription) {
            spyOn(subscription, 'unsubscribe');
        }

        component.ngOnDestroy();
        if (subscription) {
            expect(subscription.unsubscribe).toHaveBeenCalled();
        }
    });

    it('should disconnect adminSocketService on destroy', () => {
        component.ngOnDestroy();
        expect(adminSocketServiceSpy.disconnect).toHaveBeenCalled();
    });

    it('should handle ngOnDestroy when subscription is undefined', () => {
        component['gamesUpdatedSubscription'] = undefined;
        expect(() => component.ngOnDestroy()).not.toThrow();
    });
});
