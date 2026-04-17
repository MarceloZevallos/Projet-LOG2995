import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { PartyService } from '@app/services/party/party.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { GameMode } from '@common/party';
import { EMPTY, of, Subject } from 'rxjs';
import { WaitingPageComponent } from './waiting-page.component';
import { persistWaitingState } from './waiting-page.helpers';

describe('WaitingPageComponent', () => {
    const LARGE_MAP_MAX_PLAYERS = 6;

    let component: WaitingPageComponent;
    let fixture: ComponentFixture<WaitingPageComponent>;
    let start$: Subject<{ lobbyId: string }>;
    let lobbyClosed$: Subject<{ lobbyId: string }>;
    let lobbyState$: Subject<{
        id: string;
        gameId?: string;
        players: {
            socketId: string;
            userId: string;
            name: string;
            avatar?: string;
            isOrganizer?: boolean;
        }[];
        locked: boolean;
        maxPlayers: number;
    }>;
    let lobbyClientSpy: jasmine.SpyObj<LobbyClientService> & {
        lockLobby: jasmine.Spy;
        unlockLobby: jasmine.Spy;
    };
    let joinSocketServiceSpy: jasmine.SpyObj<JoinSocketService>;
    let routerSpy: jasmine.SpyObj<Router>;
    let notificationServiceSpy: jasmine.SpyObj<NotificationService>;
    let animationPreloadServiceSpy: jasmine.SpyObj<AnimationPreloadService>;
    let partyServiceSpy: jasmine.SpyObj<PartyService>;

    const character = {
        name: 'Athena',
        avatar: 'avatar.png',
        health: 6,
        speed: 4,
        attack: { base: 4, dice: 'd6' },
        defense: { base: 4, dice: 'd4' },
    };

    beforeEach(async () => {
        sessionStorage.clear();
        const persistedState = {
            lobbyId: 'party-1',
            userId: 'persisted-user',
            gameId: 'game-1',
            gameMode: GameMode.Ctf,
            maxPlayers: 4,
            gameSize: 20,
            name: 'Alice',
            avatar: 'avatar.png',
            organizer: true,
            character,
        };
        persistWaitingState(sessionStorage, persistedState);
        window.history.replaceState(persistedState, '');

        start$ = new Subject<{ lobbyId: string }>();
        lobbyClosed$ = new Subject<{ lobbyId: string }>();
        lobbyState$ = new Subject();

        routerSpy = jasmine.createSpyObj('Router', ['navigate', 'getCurrentNavigation']);
        lobbyClientSpy = jasmine.createSpyObj('LobbyClientService', [
            'connect',
            'disconnect',
            'createLobby',
            'joinLobby',
            'leaveLobby',
            'lockLobby',
            'unlockLobby',
            'getStoredMessages',
            'appendLocalMessage',
            'sendChat',
            'kickPlayer',
            'addVirtualPlayer',
            'startGame',
            'onLobbyState',
            'onPlayerRemoved',
            'onChat',
            'onKicked',
            'onLobbyCancelled',
            'onLobbyClosed',
            'onStart',
        ]);
        joinSocketServiceSpy = jasmine.createSpyObj('JoinSocketService', ['getSocketId']);
        notificationServiceSpy = jasmine.createSpyObj('NotificationService', ['showError', 'showSuccess', 'showInfo'], { notifications: signal([]) });
        animationPreloadServiceSpy = jasmine.createSpyObj('AnimationPreloadService', ['preloadAvatarAnimationsForAvatars']);
        partyServiceSpy = jasmine.createSpyObj('PartyService', ['clearParty', 'setContext', 'buildSessionPlayer']);

        lobbyClientSpy.getStoredMessages.and.returnValue([]);
        lobbyClientSpy.createLobby.and.returnValue(Promise.resolve({ status: 'ok' }));
        lobbyClientSpy.joinLobby.and.returnValue(Promise.resolve({ status: 'ok' }));
        lobbyClientSpy.addVirtualPlayer.and.returnValue(Promise.resolve({ status: 'ok' }));
        animationPreloadServiceSpy.preloadAvatarAnimationsForAvatars.and.returnValue(Promise.resolve());
        joinSocketServiceSpy.getSocketId.and.returnValue('join-socket-1');
        lobbyClientSpy.onLobbyState.and.returnValue(lobbyState$);
        lobbyClientSpy.onPlayerRemoved.and.returnValue(EMPTY);
        lobbyClientSpy.onChat.and.returnValue(EMPTY);
        lobbyClientSpy.onKicked.and.returnValue(EMPTY);
        lobbyClientSpy.onLobbyCancelled.and.returnValue(EMPTY);
        lobbyClientSpy.onLobbyClosed.and.returnValue(lobbyClosed$);
        lobbyClientSpy.onStart.and.returnValue(start$);
        partyServiceSpy.buildSessionPlayer.and.returnValue({} as never);
        routerSpy.getCurrentNavigation.and.returnValue(null);
        routerSpy.navigate.and.returnValue(Promise.resolve(true));

        await TestBed.configureTestingModule({
            imports: [WaitingPageComponent],
            providers: [
                { provide: LobbyClientService, useValue: lobbyClientSpy },
                { provide: JoinSocketService, useValue: joinSocketServiceSpy },
                { provide: Router, useValue: routerSpy },
                { provide: NotificationService, useValue: notificationServiceSpy },
                { provide: AnimationPreloadService, useValue: animationPreloadServiceSpy },
                { provide: PartyService, useValue: partyServiceSpy },
                { provide: ActivatedRoute, useValue: { queryParams: of({}) } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(WaitingPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should reuse the persisted user id when creating the lobby', () => {
        expect(lobbyClientSpy.createLobby).toHaveBeenCalledWith(jasmine.objectContaining({
            gameId: 'game-1',
            userId: 'persisted-user',
            joinSocketId: 'join-socket-1',
            gameMode: 'ctf',
            maxPlayers: 6,
        }));
    });

    it('should preload waiting room animations on init', () => {
        expect(animationPreloadServiceSpy.preloadAvatarAnimationsForAvatars).toHaveBeenCalledWith(['avatar.png', 'avatar.png']);
    });

    it('should create the lobby with the max players derived from the waiting game size', () => {
        expect(lobbyClientSpy.createLobby).toHaveBeenCalledWith(jasmine.objectContaining({
            gameId: 'game-1',
            maxPlayers: LARGE_MAP_MAX_PLAYERS,
        }));
    });

    it('should create the lobby with the waiting context values', () => {
        expect(lobbyClientSpy.createLobby).toHaveBeenCalledWith(jasmine.objectContaining({
            avatar: 'avatar.png',
            lobbyId: 'party-1',
            name: 'Alice',
            userId: 'persisted-user',
        }));
    });

    it('should persist the minimum start threshold when launching the game', () => {
        component.lobbyId = 'party-1';

        component.start();

        expect(partyServiceSpy.setContext).toHaveBeenCalledWith(jasmine.objectContaining({
            expectedPlayers: 2,
            gameId: 'game-1',
            partyId: 'party-1',
        }));
        expect(lobbyClientSpy.startGame).toHaveBeenCalledWith('party-1');
    });

    it('should ignore lobby closure during transition to game and keep lobby socket connected', () => {
        start$.next({ lobbyId: 'party-1' });
        lobbyClosed$.next({ lobbyId: 'party-1' });

        expect(notificationServiceSpy.showSuccess).toHaveBeenCalledWith('La partie démarre');
        expect(notificationServiceSpy.showError).not.toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/game']);

        fixture.destroy();

        expect(lobbyClientSpy.disconnect).not.toHaveBeenCalled();
    });

    it('should normalize the displayed max players from the waiting game size', () => {
        lobbyState$.next({
            id: 'party-1',
            gameId: 'game-1',
            locked: false,
            maxPlayers: 4,
            players: [
                { socketId: 's-1', userId: 'persisted-user', name: 'Alice', avatar: 'avatar.png', isOrganizer: true },
                { socketId: 's-2', userId: 'user-2', name: 'Bob', avatar: 'bob.png' },
                { socketId: 's-3', userId: 'user-3', name: 'Charlie', avatar: 'charlie.png' },
                { socketId: 's-4', userId: 'user-4', name: 'Dana', avatar: 'dana.png' },
            ],
        });
        fixture.detectChanges();

        expect(component.lobby()?.maxPlayers).toBe(LARGE_MAP_MAX_PLAYERS);
        expect(component.isLobbyAtCapacity()).toBe(false);
        expect(component.isLobbyLocked()).toBe(false);
    });

    it('should normalize the lobby as locked when the player count reaches max players', () => {
        lobbyState$.next({
            id: 'party-1',
            gameId: 'game-1',
            locked: false,
            maxPlayers: 4,
            players: [
                { socketId: 's-1', userId: 'persisted-user', name: 'Alice', avatar: 'avatar.png', isOrganizer: true },
                { socketId: 's-2', userId: 'user-2', name: 'Bob', avatar: 'bob.png' },
                { socketId: 's-3', userId: 'user-3', name: 'Charlie', avatar: 'charlie.png' },
                { socketId: 's-4', userId: 'user-4', name: 'Dana', avatar: 'dana.png' },
                { socketId: 's-5', userId: 'user-5', name: 'Elias', avatar: 'elias.png' },
                { socketId: 's-6', userId: 'user-6', name: 'Fiona', avatar: 'fiona.png' },
            ],
        });
        fixture.detectChanges();

        expect(component.isLobbyAtCapacity()).toBe(true);
        expect(component.isLobbyLocked()).toBe(true);
        expect(component.lobby()?.locked).toBe(true);
    });

    it('should redirect home instead of restoring the room from stale history state', () => {
        fixture.destroy();
        sessionStorage.clear();
        window.history.replaceState({
            lobbyId: 'party-1',
            userId: 'stale-user',
            gameId: 'game-1',
            maxPlayers: 4,
            gameSize: 20,
            name: 'Alice',
            avatar: 'avatar.png',
            organizer: true,
            character,
        }, '');
        lobbyClientSpy.connect.calls.reset();
        routerSpy.navigate.calls.reset();

        fixture = TestBed.createComponent(WaitingPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        expect(lobbyClientSpy.connect).not.toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/home'], { replaceUrl: true });
    });

    it('should delegate manual lock and unlock actions to the lobby client', () => {
        component.lock();
        component.unlock();

        expect(lobbyClientSpy.lockLobby).toHaveBeenCalledWith('party-1');
        expect(lobbyClientSpy.unlockLobby).toHaveBeenCalledWith('party-1');
    });

    it('should use a keepalive beacon when the organizer closes the page', () => {
        const sendBeaconSpy = spyOn(navigator, 'sendBeacon').and.returnValue(true);

        component.handlePageHide();

        expect(sendBeaconSpy).toHaveBeenCalledWith(
            'http://localhost:3000/api/lobbies/leave',
            jasmine.any(Blob),
        );
        expect(lobbyClientSpy.leaveLobby).not.toHaveBeenCalled();
        expect(partyServiceSpy.clearParty).toHaveBeenCalled();
    });

    it('should fall back to a keepalive fetch when sendBeacon cannot dispatch the leave request', async () => {
        spyOn(navigator, 'sendBeacon').and.returnValue(false);
        const fetchSpy = spyOn(window, 'fetch').and.returnValue(Promise.resolve({ ok: true } as Response));

        component.handleBeforeUnload();
        await Promise.resolve();

        expect(fetchSpy).toHaveBeenCalledWith(
            'http://localhost:3000/api/lobbies/leave',
            jasmine.objectContaining({
                body: JSON.stringify({ lobbyId: 'party-1', userId: 'persisted-user' }),
                keepalive: true,
                method: 'POST',
            }),
        );
        expect(lobbyClientSpy.leaveLobby).not.toHaveBeenCalled();
    });

    it('should trigger the unload leave flow when the organizer presses Ctrl+W', () => {
        const sendBeaconSpy = spyOn(navigator, 'sendBeacon').and.returnValue(true);

        component.handleUnloadShortcut(new KeyboardEvent('keydown', { key: 'w', ctrlKey: true }));

        expect(sendBeaconSpy).toHaveBeenCalledWith(
            'http://localhost:3000/api/lobbies/leave',
            jasmine.any(Blob),
        );
        expect(lobbyClientSpy.leaveLobby).not.toHaveBeenCalled();
    });
});
