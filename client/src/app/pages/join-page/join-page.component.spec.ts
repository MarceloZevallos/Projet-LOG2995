import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppRoutePath } from '@app/constants/navigation.constants';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { Game } from '@common/game';
import { JoinableGame } from '@common/joinable-game';
import { of, Subject } from 'rxjs';
import { JoinPageComponent } from './join-page.component';

describe('JoinPageComponent', () => {
    let component: JoinPageComponent;
    let fixture: ComponentFixture<JoinPageComponent>;
    let joinSocketServiceSpy: jasmine.SpyObj<JoinSocketService>;
    let joinableGameServiceSpy: jasmine.SpyObj<JoinableGameService>;
    let characterCreationServiceStub: CharacterCreationService;
    let joinableGamesUpdated$: Subject<void>;

    const baseGame: Game = {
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

    const dummyJoinableGame: JoinableGame = {
        _id: 'join-dummy',
        game: baseGame,
        roomId: 'room-dummy',
        playerSocketIds: [],
        characterCreationSocketIds: [],
        selectedAvatars: [],
        reservedAvatars: [],
    };

    beforeEach(async () => {
        joinableGamesUpdated$ = new Subject<void>();

        joinSocketServiceSpy = jasmine.createSpyObj('JoinSocketService', [
            'onJoinableGamesUpdated',
            'onAvatarsUpdated',
            'joinCharacterCreation',
            'updateSelectedAvatars',
            'getSocketId',
            'joinRoom',
        ]);

        joinSocketServiceSpy.onJoinableGamesUpdated.and.returnValue(joinableGamesUpdated$.asObservable());
        joinSocketServiceSpy.onAvatarsUpdated.and.returnValue(of({ selectedAvatars: [], reservedAvatars: [] }));
        joinSocketServiceSpy.getSocketId.and.returnValue('socket-1');

        joinableGameServiceSpy = jasmine.createSpyObj('JoinableGameService', [
            'getAllJoinableGames',
            'getJoinableGameAvailability',
            'createJoinableGame',
            'joinJoinableGame',
        ]);

        joinableGameServiceSpy.getAllJoinableGames.and.returnValue(of([]));
        joinableGameServiceSpy.getJoinableGameAvailability.and.returnValue(of({ available: true }));
        joinableGameServiceSpy.createJoinableGame.and.returnValue(of(dummyJoinableGame));
        joinableGameServiceSpy.joinJoinableGame.and.returnValue(of(dummyJoinableGame));

        characterCreationServiceStub = {
            previousPage: AppRoutePath.JoinGame,
            game: undefined,
            joinableGame: undefined,
            createCharacter: jasmine.createSpy('createCharacter'),
            navigateBack: jasmine.createSpy('navigateBack'),
            getAllCharacters: jasmine.createSpy('getAllCharacters'),
            deleteCharacter: jasmine.createSpy('deleteCharacter'),
        } as unknown as CharacterCreationService;

        await TestBed.configureTestingModule({
            imports: [JoinPageComponent],
            providers: [
                provideRouter([]),
                { provide: CharacterCreationService, useValue: characterCreationServiceStub },
                { provide: JoinSocketService, useValue: joinSocketServiceSpy },
                { provide: JoinableGameService, useValue: joinableGameServiceSpy },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(JoinPageComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('loadJoinableGames should filter full games', () => {
        const openGameA: JoinableGame = {
            _id: 'join-a',
            game: baseGame,
            roomId: 'room-a',
            playerSocketIds: ['p1'],
            characterCreationSocketIds: ['c1'],
            selectedAvatars: [],
            reservedAvatars: [],
        };
        const openGameB: JoinableGame = {
            _id: 'join-b',
            game: baseGame,
            roomId: 'room-b',
            playerSocketIds: [],
            characterCreationSocketIds: [],
            selectedAvatars: [],
            reservedAvatars: [],
        };

        joinableGameServiceSpy.getAllJoinableGames.and.returnValue(of([openGameA, openGameB]));

        component.loadJoinableGames();

        expect(component.joinableGames()).toEqual([openGameB, openGameA]);
    });

    it('proceedToCharacterCreation should update service and show character form', () => {
        const joinableGame: JoinableGame = {
            _id: 'join-1',
            game: baseGame,
            roomId: 'room-1',
            playerSocketIds: [],
            characterCreationSocketIds: [],
            selectedAvatars: [],
            reservedAvatars: [],
        };

        component.proceedToCharacterCreation(joinableGame);

        expect(joinSocketServiceSpy.joinCharacterCreation).toHaveBeenCalledWith(joinableGame);
        expect(characterCreationServiceStub.previousPage).toBe(AppRoutePath.JoinGame);
        expect(characterCreationServiceStub.joinableGame).toEqual(joinableGame);
        expect(component.showCreateCharacterForm()).toBeTrue();
    });

    it('should reload joinable games when the socket emits an update', () => {
        const loadJoinableGamesSpy = spyOn(component, 'loadJoinableGames').and.callThrough();

        fixture.detectChanges();
        loadJoinableGamesSpy.calls.reset();
        joinableGamesUpdated$.next();

        expect(loadJoinableGamesSpy).toHaveBeenCalledTimes(1);
    });
});
