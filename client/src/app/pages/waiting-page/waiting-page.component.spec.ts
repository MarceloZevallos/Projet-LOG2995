import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { EMPTY, of, Subject } from 'rxjs';
import { WaitingPageComponent } from './waiting-page.component';

describe('WaitingPageComponent', () => {
    let component: WaitingPageComponent;
    let fixture: ComponentFixture<WaitingPageComponent>;
    let start$: Subject<{ lobbyId: string }>;
    let lobbyClosed$: Subject<{ lobbyId: string }>;
    let lobbyClientSpy: jasmine.SpyObj<LobbyClientService>;
    let joinSocketServiceSpy: jasmine.SpyObj<JoinSocketService>;
    let routerSpy: jasmine.SpyObj<Router>;
    let notificationServiceSpy: jasmine.SpyObj<NotificationService>;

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
        window.history.replaceState({
            lobbyId: 'party-1',
            userId: 'persisted-user',
            gameId: 'game-1',
            name: 'Alice',
            avatar: 'avatar.png',
            organizer: true,
            character,
        }, '');

        start$ = new Subject<{ lobbyId: string }>();
        lobbyClosed$ = new Subject<{ lobbyId: string }>();

        routerSpy = jasmine.createSpyObj('Router', ['navigate', 'getCurrentNavigation']);
        lobbyClientSpy = jasmine.createSpyObj('LobbyClientService', [
            'connect',
            'disconnect',
            'createLobby',
            'joinLobby',
            'getStoredMessages',
            'appendLocalMessage',
            'sendChat',
            'kickPlayer',
            'lockLobby',
            'unlockLobby',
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
        notificationServiceSpy = jasmine.createSpyObj('NotificationService', ['showError', 'showSuccess']);

        lobbyClientSpy.getStoredMessages.and.returnValue([]);
        lobbyClientSpy.createLobby.and.returnValue(Promise.resolve({ status: 'ok' }));
        lobbyClientSpy.joinLobby.and.returnValue(Promise.resolve({ status: 'ok' }));
        lobbyClientSpy.addVirtualPlayer.and.returnValue(Promise.resolve({ status: 'ok' }));
        joinSocketServiceSpy.getSocketId.and.returnValue('join-socket-1');
        lobbyClientSpy.onLobbyState.and.returnValue(EMPTY);
        lobbyClientSpy.onPlayerRemoved.and.returnValue(EMPTY);
        lobbyClientSpy.onChat.and.returnValue(EMPTY);
        lobbyClientSpy.onKicked.and.returnValue(EMPTY);
        lobbyClientSpy.onLobbyCancelled.and.returnValue(EMPTY);
        lobbyClientSpy.onLobbyClosed.and.returnValue(lobbyClosed$);
        lobbyClientSpy.onStart.and.returnValue(start$);
        routerSpy.getCurrentNavigation.and.returnValue(null);
        routerSpy.navigate.and.returnValue(Promise.resolve(true));

        await TestBed.configureTestingModule({
            imports: [WaitingPageComponent],
            providers: [
                { provide: LobbyClientService, useValue: lobbyClientSpy },
                { provide: JoinSocketService, useValue: joinSocketServiceSpy },
                { provide: Router, useValue: routerSpy },
                { provide: NotificationService, useValue: notificationServiceSpy },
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
            userId: 'persisted-user',
            joinSocketId: 'join-socket-1',
        }));
    });

    it('should ignore lobby closure during transition to game and keep lobby socket connected', () => {
        start$.next({ lobbyId: 'party-1' });
        lobbyClosed$.next({ lobbyId: 'party-1' });

        expect(notificationServiceSpy.showSuccess).toHaveBeenCalledWith('La partie demarre');
        expect(notificationServiceSpy.showError).not.toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/game']);

        fixture.destroy();

        expect(lobbyClientSpy.disconnect).not.toHaveBeenCalled();
    });
});
