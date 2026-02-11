import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { AdminPageComponent } from '@app/pages/admin-page/admin-page.component';
import { AdminSocketService } from '@app/services/admin-socket.service';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';
import { of, throwError } from 'rxjs';
import SpyObj = jasmine.SpyObj;
import { EditBoardService } from '@app/services/edit-board.service';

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
            size: 10,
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
            size: 15,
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
});
