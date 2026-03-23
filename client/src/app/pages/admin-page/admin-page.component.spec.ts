import { HttpStatusCode } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { GAME_SIZES } from '@app/interfaces/game-config';
import { AdminPageComponent } from '@app/pages/admin-page/admin-page.component';
import { SizeLabelPipe } from '@app/pipes/size-label.pipe';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { AdminSocketService } from '@app/services/socket/admin-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { Game } from '@common/game';
import { of, Subject, throwError } from 'rxjs';

const routes: Routes = [];

describe('AdminPageComponent', () => {
    let component: AdminPageComponent;
    let fixture: ComponentFixture<AdminPageComponent>;
    let gameServiceSpy: jasmine.SpyObj<GameService>;
    let adminSocketServiceSpy: jasmine.SpyObj<AdminSocketService>;
    let editServiceSpy: jasmine.SpyObj<EditBoardService>;
    let routerSpy: jasmine.SpyObj<Router>;
    let notificationServiceSpy: jasmine.SpyObj<NotificationService>;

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
        notificationServiceSpy = jasmine.createSpyObj(
            'NotificationService',
            ['showError', 'showSuccess', 'showInfo', 'showWarning', 'remove'],
            { notifications: jasmine.createSpy('notifications').and.returnValue([]) },
        );

        gameServiceSpy.getAllGames.and.returnValue(of(mockGames));
        adminSocketServiceSpy.onGamesUpdated.and.returnValue(of());

        await TestBed.configureTestingModule({
            imports: [AdminPageComponent],
            providers: [
                { provide: GameService, useValue: gameServiceSpy },
                { provide: AdminSocketService, useValue: adminSocketServiceSpy },
                { provide: Router, useValue: routerSpy },
                { provide: EditBoardService, useValue: editServiceSpy },
                { provide: NotificationService, useValue: notificationServiceSpy },
                provideHttpClientTesting(),
                provideRouter(routes),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(AdminPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should load games on init', () => {
        expect(gameServiceSpy.getAllGames).toHaveBeenCalled();
        expect(component.gameList()).toEqual(mockGames);
        expect(component.length()).toBe(mockGames.length);
    });

    it('should navigate to editor and store board id', () => {
        component.enterEditionMode('123');
        expect(editServiceSpy.boardId).toBe('123');
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/editor']);
    });

    it('should change visibility with the updated value', () => {
        const updatedGame = { ...mockGames[0], isHidden: true };
        gameServiceSpy.changeVisibility.and.returnValue(of(updatedGame));

        component.changeVisibility(mockGames[0]);

        expect(gameServiceSpy.changeVisibility).toHaveBeenCalledWith(mockGames[0]);
        expect(component.gameList()[0].isHidden).toBeTrue();
    });

    it('should show an error when visibility change fails', () => {
        gameServiceSpy.changeVisibility.and.returnValue(throwError(() => new Error('test')));

        component.changeVisibility(mockGames[0]);

        expect(notificationServiceSpy.showError).toHaveBeenCalled();
    });

    it('should open and close delete confirmation', () => {
        component.requestDeleteGame(mockGames[0]);
        expect(component.isDeleteConfirmationOpen(mockGames[0])).toBeTrue();

        component.cancelDeleteGame();
        expect(component.pendingDeletionKey()).toBeNull();
    });

    it('should delete the selected game', () => {
        gameServiceSpy.deleteGame.and.returnValue(of(undefined));
        component.gameList.set([...mockGames]);

        component.requestDeleteGame(mockGames[0]);
        component.deleteGame(mockGames[0]);

        expect(gameServiceSpy.deleteGame).toHaveBeenCalledWith(mockGames[0]);
        expect(component.gameList().length).toBe(1);
        expect(component.length()).toBe(1);
    });

    it('should handle delete not found', () => {
        gameServiceSpy.deleteGame.and.returnValue(throwError(() => ({ status: HttpStatusCode.NotFound })));

        component.deleteGame(mockGames[0]);

        expect(notificationServiceSpy.showError).toHaveBeenCalled();
    });

    it('should handle delete conflict', () => {
        gameServiceSpy.deleteGame.and.returnValue(throwError(() => ({ status: HttpStatusCode.Conflict })));

        component.deleteGame(mockGames[0]);

        expect(notificationServiceSpy.showError).toHaveBeenCalledWith(
            "Suppression impossible: le jeu est en cours d'utilisation.",
        );
    });

    it('should handle generic delete errors', () => {
        gameServiceSpy.deleteGame.and.returnValue(throwError(() => ({ status: HttpStatusCode.InternalServerError })));

        component.deleteGame(mockGames[0]);

        expect(notificationServiceSpy.showError).toHaveBeenCalled();
    });

    it('should navigate to game creation page', () => {
        component.openCreateGameForm();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/board-creation']);
    });

    it('should navigate to home', () => {
        component.goToHome();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/home']);
    });

    it('should reload games when the socket emits an update', () => {
        const updates = new Subject<void>();
        adminSocketServiceSpy.onGamesUpdated.and.returnValue(updates.asObservable());
        const loadGamesSpy = spyOn(component as unknown as { loadGames(): void }, 'loadGames');

        component.ngOnInit();
        updates.next();

        expect(loadGamesSpy).toHaveBeenCalledTimes(2);
    });

    it('should disconnect the admin socket on destroy', () => {
        component.ngOnDestroy();
        expect(adminSocketServiceSpy.disconnect).toHaveBeenCalled();
    });

    it('should expose the size labels used by the template', () => {
        const pipe = new SizeLabelPipe();
        expect(pipe.transform(GAME_SIZES.small.gridSize)).toBe('Petit');
        expect(pipe.transform(GAME_SIZES.medium.gridSize)).toBe('Moyen');
        expect(pipe.transform(GAME_SIZES.large.gridSize)).toBe('Grand');
    });
});
