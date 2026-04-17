import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { AppRoutePath } from '@app/constants/navigation.constants';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { GameService } from '@app/services/game/game.service';
import { AdminSocketService } from '@app/services/socket/admin-socket.service';
import { Game } from '@common/game';
import { of, Subject, throwError } from 'rxjs';
import { GameCreationPageComponent } from './game-creation-page.component';

const SMALL_GAME_SIZE = 10;

describe('GameCreationPageComponent', () => {
    let component: GameCreationPageComponent;
    let fixture: ComponentFixture<GameCreationPageComponent>;
    let gameServiceSpy: jasmine.SpyObj<GameService>;
    let routerSpy: jasmine.SpyObj<Router>;
    let characterCreationServiceStub: CharacterCreationService;
    let adminSocketServiceSpy: jasmine.SpyObj<AdminSocketService>;
    let gamesUpdated$: Subject<void>;

    const mockGames: Game[] = [
        {
            _id: 'game-1',
            name: 'Test Game 1',
            description: 'Description 1',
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
        },
        {
            _id: 'game-2',
            name: 'Test Game 2',
            description: 'Description 2',
            size: 15,
            mode: 2,
            grid: [],
            listIndex: 1,
            isHidden: true,
            lastModified: new Date(),
            objects: { spawn: [], attackSanctuaries: [], healthSanctuaries: [] },
            previewImage: '',
        },
    ];

    beforeEach(async () => {
        const spy = jasmine.createSpyObj('GameService', ['getVisibleGames']);
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);
        gamesUpdated$ = new Subject<void>();
        adminSocketServiceSpy = jasmine.createSpyObj('AdminSocketService', ['onGamesUpdated', 'disconnect']);
        adminSocketServiceSpy.onGamesUpdated.and.returnValue(gamesUpdated$.asObservable());
        characterCreationServiceStub = {
            previousPage: AppRoutePath.GameCreation,
            game: undefined,
            joinableGame: undefined,
            createCharacter: jasmine.createSpy('createCharacter'),
            navigateBack: jasmine.createSpy('navigateBack'),
            getAllCharacters: jasmine.createSpy('getAllCharacters'),
            deleteCharacter: jasmine.createSpy('deleteCharacter'),
        } as unknown as CharacterCreationService;

        await TestBed.configureTestingModule({
            imports: [GameCreationPageComponent, ReactiveFormsModule],
            providers: [
                { provide: GameService, useValue: spy },
                { provide: Router, useValue: routerSpy },
                { provide: CharacterCreationService, useValue: characterCreationServiceStub },
                { provide: AdminSocketService, useValue: adminSocketServiceSpy },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(GameCreationPageComponent);
        component = fixture.componentInstance;
        gameServiceSpy = TestBed.inject(GameService) as jasmine.SpyObj<GameService>;
        gameServiceSpy.getVisibleGames.and.returnValue(of([]));
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('ngOnInit', () => {
        it('should call loadGames on init', () => {
            const componentWithPrivateApi = component as unknown as { loadGames(): void };
            const loadGamesSpy = spyOn(componentWithPrivateApi, 'loadGames');
            component.ngOnInit();
            expect(loadGamesSpy).toHaveBeenCalled();
        });
    });

    describe('game loading', () => {
        it('should load visible games successfully on init', () => {
            const visibleGames = mockGames.filter(game => !game.isHidden);
            gameServiceSpy.getVisibleGames.and.returnValue(of(visibleGames));

            component.ngOnInit();

            expect(component.gameList()).toEqual(visibleGames);
        });

        it('should handle error when loading games on init', () => {
            gameServiceSpy.getVisibleGames.and.returnValue(throwError(() => new Error('Error')));

            component.ngOnInit();

            expect(component.gameList()).toEqual([]);
        });
    });

    it('should refresh when games updated event happens', () => {
        const visibleGames = mockGames.filter(game => !game.isHidden);
        gameServiceSpy.getVisibleGames.and.returnValue(of(visibleGames));

        component.ngOnInit();
        gamesUpdated$.next();

        expect(component.gameList()).toEqual(visibleGames);
    });

    it('should show size label', () => {
        expect(component.getSizeLabel(SMALL_GAME_SIZE)).toBe('Petit');
    });

    it('proceedToCharacterCreation should modify character creation service and show character  form', () => {
        component.proceedToCharacterCreation(mockGames[0]);

        expect(characterCreationServiceStub.previousPage).toBe(AppRoutePath.GameCreation);
        expect(characterCreationServiceStub.game).toEqual(mockGames[0]);
        expect(characterCreationServiceStub.joinableGame).toBeUndefined();
        expect(component.showCreateCharacterForm()).toBeTrue();
    });

    it('navigateBack should remove character form', () => {
        component.showCreateCharacterForm.set(true);

        component.navigateBack();

        expect(component.showCreateCharacterForm()).toBeFalse();
    });

    it('ngOnDestroy should disconnect admin socket', () => {
        component.ngOnDestroy();

        expect(adminSocketServiceSpy.disconnect).toHaveBeenCalled();
    });
});
