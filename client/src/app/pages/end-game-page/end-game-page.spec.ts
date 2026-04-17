import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { EndGamePageComponent } from '@app/pages/end-game-page/end-game-page.component';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { ChatMessage } from '@app/services/lobby/lobby-client.types';
import { PartyService } from '@app/services/party/party.service';
import { PartyContext } from '@app/services/party/party.types';
import { NotificationService } from '@app/services/utils/notification.service';
import { EndGamePlayerSummary, EndGameStatistics } from '@common/party';
import { Subject } from 'rxjs';

const LEGACY_DEALT_DAMAGE = 14;
const TOO_LONG_MESSAGE_LENGTH = 201;

describe('EndGamePageComponent', () => {
    let component: EndGamePageComponent;
    let fixture: ComponentFixture<EndGamePageComponent>;
    let originalHistoryState: unknown;

    let partyService: jasmine.SpyObj<PartyService>;
    let lobbyClient: jasmine.SpyObj<LobbyClientService>;
    let notificationService: jasmine.SpyObj<NotificationService>;
    let router: jasmine.SpyObj<Router>;
    let chatSubject: Subject<ChatMessage>;

    beforeEach(async () => {
        originalHistoryState = window.history.state;
        chatSubject = new Subject<ChatMessage>();

        partyService = jasmine.createSpyObj<PartyService>('PartyService', ['context', 'clearParty']);
        lobbyClient = jasmine.createSpyObj<LobbyClientService>('LobbyClientService', [
            'connect',
            'disconnect',
            'isConnected',
            'onChat',
            'joinLobby',
            'getStoredMessages',
            'sendChat',
        ]);
        notificationService = jasmine.createSpyObj<NotificationService>('NotificationService', ['showError']);
        router = jasmine.createSpyObj<Router>('Router', ['navigate']);

        lobbyClient.onChat.and.returnValue(chatSubject.asObservable());
        lobbyClient.isConnected.and.returnValue(false);
        lobbyClient.joinLobby.and.returnValue(Promise.resolve({ status: 'ok' }));
        lobbyClient.getStoredMessages.and.returnValue([]);
        router.navigate.and.returnValue(Promise.resolve(true));

        await TestBed.configureTestingModule({
            imports: [EndGamePageComponent],
            providers: [
                { provide: PartyService, useValue: partyService },
                { provide: LobbyClientService, useValue: lobbyClient },
                { provide: NotificationService, useValue: notificationService },
                { provide: Router, useValue: router },
            ],
        }).compileComponents();
    });

    afterEach(() => {
        window.history.replaceState(originalHistoryState ?? {}, '', window.location.pathname);
    });

    it('should initialize in read-only mode when party context is missing', () => {
        const chatMessages: ChatMessage[] = [{
            userId: 'system',
            name: 'Systeme',
            message: 'La partie est terminee.',
            at: '2026-04-12T00:00:00.000Z',
            lobbyId: 'party-1',
        }];
        partyService.context.and.returnValue(null);
        setNavigationState({
            reason: 'Victoire de Ares',
            winnerName: 'Ares',
            chatMessages,
        });

        fixture = TestBed.createComponent(EndGamePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        expect(component.message()).toBe('Victoire de Ares');
        expect(component.currentUserName()).toBe('Ares');
        expect(component.messages()).toEqual(chatMessages);
        expect(component.canSendMessage()).toBeFalse();
        expect(notificationService.showError).not.toHaveBeenCalled();
        expect(lobbyClient.connect).not.toHaveBeenCalled();
        expect(lobbyClient.joinLobby).not.toHaveBeenCalled();
    });

    it('should map legacy player summaries when full statistics are not provided', () => {
        const playerSummaries: EndGamePlayerSummary[] = [{
            id: 'p1',
            name: 'Ares',
            avatar: 'assets/avatars/ares.png',
            victories: 3,
            defeats: 1,
            totalHealthLost: 6,
            totalHealthDealt: LEGACY_DEALT_DAMAGE,
            visitedTilesPercentage: 57,
        }];
        partyService.context.and.returnValue(null);
        setNavigationState({ playerSummaries });

        fixture = TestBed.createComponent(EndGamePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        expect(component.playerStatistics().length).toBe(1);
        expect(component.playerStatistics()[0].combats).toBe(0);
        expect(component.playerStatistics()[0].hpDealt).toBe(LEGACY_DEALT_DAMAGE);
        expect(component.globalStatistics().totalTurns).toBe(0);
    });

    it('should initialize chat and statistics from navigation state', () => {
        const context = createPartyContext();
        const statistics: EndGameStatistics = {
            players: [{
                id: 'player-1',
                name: 'Ares',
                avatar: 'assets/avatars/ares.png',
                combats: 3,
                victories: 2,
                defeats: 1,
                hpLost: 6,
                hpDealt: 11,
                tilesVisitedPercentage: 42.5,
                abandoned: false,
            }],
            global: {
                gameDurationSeconds: 3723,
                totalTurns: 16,
                tilesVisitedPercentage: 67.8,
                doorsManipulatedPercentage: 54.2,
                sanctuariesUsedPercentage: 12.4,
                flagHoldersCount: 3,
                doorsApplicable: true,
                sanctuariesApplicable: true,
                flagHoldersApplicable: false,
            },
        };
        const storedMessage: ChatMessage = {
            userId: 'player-1',
            name: 'Ares',
            message: 'Bien joue!',
            at: '2026-04-12T00:00:00.000Z',
            lobbyId: 'party-1',
        };

        partyService.context.and.returnValue(context);
        lobbyClient.getStoredMessages.and.returnValue([storedMessage]);
        setNavigationState({
            reason: 'Victoire de Ares',
            statistics,
        });

        fixture = TestBed.createComponent(EndGamePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        expect(component.message()).toBe('Victoire de Ares');
        expect(component.currentUserName()).toBe('Ares');
        expect(component.playerStatistics().length).toBe(1);
        expect(component.playerStatistics()[0].name).toBe('Ares');
        expect(component.globalStatistics().gameDuration).toBe('62:03');
        expect(component.messages()).toEqual([storedMessage]);
        expect(component.globalStatistics().showDoorsStatistics).toBeTrue();
        expect(component.globalStatistics().showSanctuariesStatistics).toBeTrue();
        expect(component.globalStatistics().showFlagHoldersStatistics).toBeFalse();
        expect(lobbyClient.connect).toHaveBeenCalled();
        expect(lobbyClient.joinLobby).toHaveBeenCalledWith('party-1', 'player-1', 'Ares', 'assets/avatars/ares.png');
        expect(lobbyClient.getStoredMessages).toHaveBeenCalledWith('party-1');
    });

    it('should preserve journal messages and show CTF flag-holder metric when mode is CTF', () => {
        const context = createPartyContext('ctf');
        const journalMessages: ChatMessage[] = [{
            userId: 'journal',
            name: 'Journal',
            message: 'Ares a ramasse le drapeau.',
            at: '2026-04-12T00:00:00.000Z',
            lobbyId: 'party-1',
        }];
        partyService.context.and.returnValue(context);
        setNavigationState({
            gameMode: 'ctf',
            journalMessages,
            statistics: {
                players: [],
                global: {
                    gameDurationSeconds: 60,
                    totalTurns: 3,
                    tilesVisitedPercentage: 20,
                    doorsManipulatedPercentage: 0,
                    sanctuariesUsedPercentage: 0,
                    flagHoldersCount: 2,
                },
            } satisfies EndGameStatistics,
        });

        fixture = TestBed.createComponent(EndGamePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        expect(component.journalMessages()).toEqual(journalMessages);
        expect(component.globalStatistics().showFlagHoldersStatistics).toBeTrue();
        expect(component.globalStatistics().flagHoldersCount).toBe(2);
    });

    it('should sort statistics by selected column and toggle direction', () => {
        partyService.context.and.returnValue(createPartyContext());
        setNavigationState({
            statistics: {
                players: [
                    {
                        id: 'p1',
                        name: 'Zeus',
                        avatar: 'a',
                        combats: 5,
                        victories: 1,
                        defeats: 0,
                        hpLost: 10,
                        hpDealt: 15,
                        tilesVisitedPercentage: 80,
                        abandoned: false,
                    },
                    {
                        id: 'p2',
                        name: 'Ares',
                        avatar: 'b',
                        combats: 2,
                        victories: 2,
                        defeats: 1,
                        hpLost: 3,
                        hpDealt: 9,
                        tilesVisitedPercentage: 60,
                        abandoned: false,
                    },
                ],
                global: {
                    gameDurationSeconds: 0,
                    totalTurns: 0,
                    tilesVisitedPercentage: 0,
                    doorsManipulatedPercentage: 0,
                    sanctuariesUsedPercentage: 0,
                    flagHoldersCount: 0,
                },
            },
        });

        fixture = TestBed.createComponent(EndGamePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        expect(component.sortedPlayerStatistics().map((player) => player.name)).toEqual(['Ares', 'Zeus']);

        component.sortBy('combats');
        expect(component.sortedPlayerStatistics().map((player) => player.name)).toEqual(['Ares', 'Zeus']);

        component.sortBy('combats');
        expect(component.sortedPlayerStatistics().map((player) => player.name)).toEqual(['Zeus', 'Ares']);
    });

    it('should clear party and navigate home when returning to initial view', () => {
        partyService.context.and.returnValue(createPartyContext());

        fixture = TestBed.createComponent(EndGamePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        component.returnToInitialView();

        expect(partyService.clearParty).toHaveBeenCalled();
        expect(router.navigate).toHaveBeenCalled();
    });

    it('should send chat messages and enforce max message length', () => {
        partyService.context.and.returnValue(createPartyContext());

        fixture = TestBed.createComponent(EndGamePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        component.onChatMessageSent('Salut equipe');
        expect(lobbyClient.sendChat).toHaveBeenCalledWith('party-1', 'player-1', 'Salut equipe');

        component.onChatMessageSent('x'.repeat(TOO_LONG_MESSAGE_LENGTH));
        expect(notificationService.showError).toHaveBeenCalledWith('Le message doit contenir au maximum 200 caracteres.');
    });
});

function setNavigationState(state: unknown): void {
    window.history.replaceState(state, '', window.location.pathname);
}

function createPartyContext(gameMode: 'classic' | 'ctf' = 'classic'): PartyContext {
    return {
        partyId: 'party-1',
        gameId: 'game-1',
        gameMode,
        expectedPlayers: 2,
        debugMode: false,
        player: {
            attributes: {
                id: 'player-1',
                name: 'Ares',
                avatar: 'assets/avatars/ares.png',
                isOrganizer: false,
                stats: {
                    maxHealth: 10,
                    speed: 5,
                    attack: 4,
                    defense: 3,
                },
                dice: {
                    attack: 6,
                    defense: 4,
                },
                initialSpawn: { row: 0, col: 0 },
            },
            state: {
                position: { row: 0, col: 0 },
                health: 10,
                movementLeft: 5,
                actionLeft: 1,
                victories: 0,
                visitedTilesCount: 0,
                visitedTilesPercentage: 0,
                team: null,
                active: true,
                carriedFlag: undefined,
                spawn: { row: 0, col: 0 },
                abandoned: false,
            },
        },
    } as unknown as PartyContext;
}
