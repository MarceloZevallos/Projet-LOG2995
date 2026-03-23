/* eslint-disable max-lines */
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { BoardConfigService } from '@app/services/board/board-config.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { SelectorService } from '@app/services/editor/selector.service';
import { MovementService } from '@app/services/game/movement.service';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { PartyContext, PartyService } from '@app/services/party/party.service';
import { GameEndedPayload, GameSocketService } from '@app/services/socket/game-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { GridCoord } from '@common/game';
import { CombatFeedback, CombatPosture, CombatState, PartyPlayer, PartySnapshot, SessionState, TurnPhase, TurnState } from '@common/party';
import { Subject } from 'rxjs';
import { GamePageComponent } from './game-page.component';

type BoardServiceStub = Pick<BoardConfigService, 'createBoard'>;
type EditBoardServiceStub = Pick<EditBoardService, 'boardId' | 'getBoard' | 'objects'>;
type SelectorServiceStub = Pick<SelectorService, 'initItemsEdit'>;
type MovementServiceStub = Pick<MovementService, 'calculateReachableTiles' | 'getDirectionVector'>;
type LobbyClientServiceStub = Pick<LobbyClientService, 'connect' | 'createLobby' | 'disconnect' | 'joinLobby' | 'onChat'>;
type NotificationServiceStub = Pick<NotificationService, 'showError' | 'showSuccess'>;
type RouterStub = Pick<Router, 'navigate'>;
type PartyServiceStub = Pick<PartyService, 'clearParty' | 'context' | 'updateDebugMode' | 'updateGameId'>;
type GameSocketServiceStub = Pick<
    GameSocketService,
    'chooseCombatPosture' | 'createSession' | 'endTurn' | 'executeAttack' | 'getSnapshot' | 'joinSession' | 'leaveSession'
    | 'onGameEnded' | 'onSessionClosed' | 'onSessionUpdated' | 'onTimerTick' | 'startSession'
>;
type GamePagePrivateApi = {
    dismissCombatNotification: () => void;
    handleGameEnded: (payload: GameEndedPayload) => void;
    handleSessionUpdated: (snapshot: PartySnapshot) => Promise<void>;
    movePlayer: (cell: Cell) => void;
    navigateHome: () => Promise<void>;
    partyId: WritableSignal<string | null>;
    playerId: WritableSignal<string | null>;
};

const REDIRECT_DELAY_MS = 25;
const TURN_SECONDS = 30;
const PRE_TURN_SECONDS = 3;
const MAX_HEALTH = 6;
const PLAYER_SPEED = 4;
const SPAWN_POINT: GridCoord = { row: 0, col: 0 };
const HOST_POSITION: GridCoord = { row: 0, col: 0 };
const GUEST_POSITION: GridCoord = { row: 1, col: 0 };

describe('GamePageComponent', () => {
    let component: GamePageComponent;
    let fixture: ComponentFixture<GamePageComponent>;
    let originalImage: typeof Image;
    let boardServiceStub: BoardServiceStub;
    let editBoardServiceStub: EditBoardServiceStub;
    let selectorServiceStub: SelectorServiceStub;
    let movementServiceStub: MovementServiceStub;
    let lobbyClientServiceStub: LobbyClientServiceStub;
    let notificationServiceStub: NotificationServiceStub;
    let partyServiceStub: PartyServiceStub;
    let routerStub: RouterStub;
    let gameSocketServiceStub: GameSocketServiceStub;
    let sessionUpdated$: Subject<PartySnapshot>;
    let timerTick$: Subject<TurnState>;
    let gameEnded$: Subject<GameEndedPayload>;
    let sessionClosed$: Subject<void>;

    beforeEach(async () => {
        originalImage = window.Image;
        window.Image = MockImage as unknown as typeof Image;

        sessionUpdated$ = new Subject<PartySnapshot>();
        timerTick$ = new Subject<TurnState>();
        gameEnded$ = new Subject<GameEndedPayload>();
        sessionClosed$ = new Subject<void>();

        boardServiceStub = {
            createBoard: jasmine.createSpy('createBoard').and.callFake(() => createBoard()),
        };
        editBoardServiceStub = {
            boardId: '',
            getBoard: jasmine.createSpy('getBoard').and.callFake(async () => createBoard()),
            objects: { spawn: [SPAWN_POINT] },
        };
        selectorServiceStub = {
            initItemsEdit: jasmine.createSpy('initItemsEdit'),
        };
        movementServiceStub = {
            calculateReachableTiles: jasmine.createSpy('calculateReachableTiles'),
            getDirectionVector: jasmine.createSpy('getDirectionVector').and.returnValue({ row: 1, col: 0 }),
        };
        lobbyClientServiceStub = {
            connect: jasmine.createSpy('connect'),
            createLobby: jasmine.createSpy('createLobby').and.returnValue(Promise.resolve({ status: 'ok' })),
            disconnect: jasmine.createSpy('disconnect'),
            joinLobby: jasmine.createSpy('joinLobby').and.returnValue(Promise.resolve({ status: 'ok' })),
            onChat: jasmine.createSpy('onChat').and.returnValue(new Subject().asObservable()),
        };
        notificationServiceStub = {
            showError: jasmine.createSpy('showError'),
            showSuccess: jasmine.createSpy('showSuccess'),
        };
        partyServiceStub = {
            context: signal<PartyContext | null>(createPartyContext()),
            updateGameId: jasmine.createSpy('updateGameId'),
            updateDebugMode: jasmine.createSpy('updateDebugMode'),
            clearParty: jasmine.createSpy('clearParty'),
        };
        routerStub = {
            navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)),
        };
        gameSocketServiceStub = {
            chooseCombatPosture: jasmine.createSpy('chooseCombatPosture'),
            createSession: jasmine.createSpy('createSession'),
            endTurn: jasmine.createSpy('endTurn'),
            executeAttack: jasmine.createSpy('executeAttack'),
            getSnapshot: jasmine.createSpy('getSnapshot').and.returnValue(Promise.resolve(null)),
            joinSession: jasmine.createSpy('joinSession'),
            leaveSession: jasmine.createSpy('leaveSession'),
            onGameEnded: jasmine.createSpy('onGameEnded').and.returnValue(gameEnded$.asObservable()),
            onSessionClosed: jasmine.createSpy('onSessionClosed').and.returnValue(sessionClosed$.asObservable()),
            onSessionUpdated: jasmine.createSpy('onSessionUpdated').and.returnValue(sessionUpdated$.asObservable()),
            onTimerTick: jasmine.createSpy('onTimerTick').and.returnValue(timerTick$.asObservable()),
            startSession: jasmine.createSpy('startSession'),
        };

        TestBed.overrideComponent(GamePageComponent, {
            set: { template: '' },
        });
        await TestBed.configureTestingModule({
            imports: [GamePageComponent],
            providers: [
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: BoardConfigService, useValue: boardServiceStub },
                { provide: EditBoardService, useValue: editBoardServiceStub },
                { provide: GameSocketService, useValue: gameSocketServiceStub },
                { provide: LobbyClientService, useValue: lobbyClientServiceStub },
                { provide: MovementService, useValue: movementServiceStub },
                { provide: NotificationService, useValue: notificationServiceStub },
                { provide: PartyService, useValue: partyServiceStub },
                { provide: Router, useValue: routerStub },
                { provide: SelectorService, useValue: selectorServiceStub },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(GamePageComponent);
        component = fixture.componentInstance;
    });

    afterEach(() => {
        window.Image = originalImage;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should show an error and navigate home when the party context is missing', async () => {
        const privateApi = getPrivateApi(component);
        partyServiceStub.context.set(null);
        spyOn(privateApi, 'navigateHome').and.returnValue(Promise.resolve());

        await component.ngOnInit();

        expect(notificationServiceStub.showError).toHaveBeenCalledWith('Contexte de partie introuvable.');
        expect(privateApi.navigateHome).toHaveBeenCalled();
    });

    it('should create a session for the organizer when no snapshot exists yet', async () => {
        await component.ngOnInit();

        expect(gameSocketServiceStub.createSession).toHaveBeenCalledWith(
            jasmine.objectContaining({
                gameId: 'game-test',
                partyId: 'party-test',
                spawnPoints: [SPAWN_POINT],
            }),
        );
    });

    it('should send endTurn and reset action mode when identifiers are available', () => {
        const privateApi = getPrivateApi(component);
        privateApi.partyId.set('party-test');
        privateApi.playerId.set('host');
        component.actionPrimed.set(true);

        component.endTurn();

        expect(component.actionPrimed()).toBeFalse();
        expect(gameSocketServiceStub.endTurn).toHaveBeenCalledWith({ partyId: 'party-test', playerId: 'host' });
    });

    it('should toggle action mode only during the current player turn', () => {
        spyOn(component, 'isPlayerTurn').and.returnValue(true);

        component.prepareAction();
        expect(component.actionPrimed()).toBeTrue();

        component.prepareAction();
        expect(component.actionPrimed()).toBeFalse();
    });

    it('should ignore action preparation outside the current player turn', () => {
        spyOn(component, 'isPlayerTurn').and.returnValue(false);

        component.prepareAction();

        expect(component.actionPrimed()).toBeFalse();
    });

    it('should return true when the current player is active during the turn phase', () => {
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        component.player.set(host);
        component.activePlayer.set(host);
        component.snapshot.set(createSnapshot([host], TurnPhase.Turn));

        expect(component.isPlayerTurn()).toBeTrue();
    });

    it('should execute an attack when clicking an adjacent opponent in action mode', () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        const guest = createPlayer({ id: 'guest', isOrganizer: false, name: 'Guest', position: GUEST_POSITION });
        privateApi.partyId.set('party-test');
        privateApi.playerId.set('host');
        component.player.set(host);
        component.activePlayer.set(host);
        component.snapshot.set(createSnapshot([host, guest], TurnPhase.Turn));
        component.actionPrimed.set(true);

        component.onCellClick({
            cell: component.board().grid.cells[GUEST_POSITION.col][GUEST_POSITION.row],
            event: new MouseEvent('click'),
        });

        expect(gameSocketServiceStub.executeAttack).toHaveBeenCalledWith({
            attackerId: 'host',
            partyId: 'party-test',
            targetId: 'guest',
        });
    });

    it('should expose combat UI only to participants', () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        const guest = createPlayer({ id: 'guest', isOrganizer: false, name: 'Guest', position: GUEST_POSITION });
        const spectator = createPlayer({ id: 'spectator', isOrganizer: false, name: 'Spectator', position: { row: 2, col: 0 } });

        component.snapshot.set(
            createSnapshot([host, guest, spectator], TurnPhase.Combat, createCombatState(host.attributes.id, guest.attributes.id)),
        );
        privateApi.playerId.set('host');
        component.player.set(host);

        expect(component.shouldShowCombatUi()).toBeTrue();

        privateApi.playerId.set('spectator');
        component.player.set(spectator);
        expect(component.shouldShowCombatUi()).toBeFalse();
    });

    it('should send chooseCombatPosture for a combat participant who can still act', () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        const guest = createPlayer({ id: 'guest', isOrganizer: false, name: 'Guest', position: GUEST_POSITION });
        privateApi.partyId.set('party-test');
        privateApi.playerId.set('host');
        component.player.set(host);
        component.snapshot.set(createSnapshot([host, guest], TurnPhase.Combat, createCombatState(host.attributes.id, guest.attributes.id)));

        component.chooseCombatPosture(CombatPosture.Offensive);

        expect(gameSocketServiceStub.chooseCombatPosture).toHaveBeenCalledWith({
            partyId: 'party-test',
            playerId: 'host',
            posture: CombatPosture.Offensive,
        });
    });

    it('should hide the combat countdown for spectators', () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        const guest = createPlayer({ id: 'guest', isOrganizer: false, name: 'Guest', position: GUEST_POSITION });
        const spectator = createPlayer({ id: 'spectator', isOrganizer: false, name: 'Spectator', position: { row: 2, col: 0 } });

        component.snapshot.set(
            createSnapshot([host, guest, spectator], TurnPhase.Combat, createCombatState(host.attributes.id, guest.attributes.id)),
        );
        privateApi.playerId.set('spectator');
        component.player.set(spectator);

        expect(component.countdownPrefix()).toBe('En attente');
        expect(component.countdownLabel()).toBe('--');
    });

    it('should mark the countdown as critical when five seconds or less remain', () => {
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        const snapshot = createSnapshot([host], TurnPhase.Turn);

        snapshot.turn.turnRemainingSeconds = 5;
        component.snapshot.set(snapshot);

        expect(component.isCountdownCritical()).toBeTrue();
    });

    it('should show a combat notification only for participants when a combat result arrives', async () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        const guest = createPlayer({ id: 'guest', isOrganizer: false, name: 'Guest', position: GUEST_POSITION });
        const previousSnapshot = createSnapshot([host, guest], TurnPhase.Combat, createCombatState(host.attributes.id, guest.attributes.id));
        const nextSnapshot = createSnapshot([host, guest], TurnPhase.Turn);

        nextSnapshot.combatFeedback = createCombatFeedback(host.attributes.id, guest.attributes.id, host.attributes.id, guest.attributes.id);
        component.snapshot.set(previousSnapshot);
        privateApi.playerId.set('host');

        await privateApi.handleSessionUpdated(nextSnapshot);

        expect(component.combatNotification()).toEqual({
            feedbackId: 1,
            message: 'Vous remportez le combat.',
            title: 'Victoire',
        });

        privateApi.dismissCombatNotification();
        expect(component.combatNotification()).toBeNull();
    });

    it('should stop showing the initial loading state once the first snapshot assets are preloaded', async () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });

        expect(component.isAssetLoading()).toBeTrue();

        await privateApi.handleSessionUpdated(createSnapshot([host], TurnPhase.Turn));

        expect(component.isAssetLoading()).toBeFalse();
    });

    it('should not show a combat notification to spectators', async () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        const guest = createPlayer({ id: 'guest', isOrganizer: false, name: 'Guest', position: GUEST_POSITION });
        const spectator = createPlayer({ id: 'spectator', isOrganizer: false, name: 'Spectator', position: { row: 2, col: 0 } });
        const previousSnapshot = createSnapshot(
            [host, guest, spectator],
            TurnPhase.Combat,
            createCombatState(host.attributes.id, guest.attributes.id),
        );
        const nextSnapshot = createSnapshot([host, guest, spectator], TurnPhase.Turn);

        nextSnapshot.combatFeedback = createCombatFeedback(host.attributes.id, guest.attributes.id, host.attributes.id, guest.attributes.id);
        component.snapshot.set(previousSnapshot);
        privateApi.playerId.set('spectator');

        await privateApi.handleSessionUpdated(nextSnapshot);

        expect(component.combatNotification()).toBeNull();
    });

    it('should keep the combat popup state until the finishing animation completes', async () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        const guest = createPlayer({ id: 'guest', isOrganizer: false, name: 'Guest', position: GUEST_POSITION });
        const previousSnapshot = createSnapshot([host, guest], TurnPhase.Combat, createCombatState(host.attributes.id, guest.attributes.id));
        const nextSnapshot = createSnapshot([host, guest], TurnPhase.Turn);

        component.snapshot.set(previousSnapshot);
        privateApi.playerId.set('host');
        nextSnapshot.combatFeedback = createCombatFeedback(host.attributes.id, guest.attributes.id, host.attributes.id, guest.attributes.id);

        await privateApi.handleSessionUpdated(nextSnapshot);

        expect(component.shouldShowCombatUi()).toBeTrue();
        expect(component.displayedCombat()?.result).toEqual(nextSnapshot.combatFeedback.result);

        component.handleCombatFinishingAnimationCompleted();

        expect(component.shouldShowCombatUi()).toBeFalse();
        expect(component.displayedCombat()).toBeUndefined();
    });

    it('should move the player when a valid keyboard shortcut is used during the turn', () => {
        const privateApi = getPrivateApi(component);
        const host = createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION });
        spyOn(component, 'isPlayerTurn').and.returnValue(true);
        spyOn(privateApi, 'movePlayer');
        component.player.set(host);

        component.handleKeyboard(new KeyboardEvent('keyup', { key: 'w' }));

        expect(privateApi.movePlayer).toHaveBeenCalled();
    });

    it('should ignore keyboard input when the key is not mapped to movement', () => {
        const privateApi = getPrivateApi(component);
        spyOn(component, 'isPlayerTurn').and.returnValue(true);
        spyOn(privateApi, 'movePlayer');

        component.handleKeyboard(new KeyboardEvent('keyup', { key: 'x' }));

        expect(privateApi.movePlayer).not.toHaveBeenCalled();
    });

    it('should show the end reason and navigate home after the redirect delay', () => {
        const privateApi = getPrivateApi(component);
        spyOn(privateApi, 'navigateHome').and.returnValue(Promise.resolve());
        jasmine.clock().install();

        try {
            privateApi.handleGameEnded({
                reason: 'Partie terminee',
                redirectInMs: REDIRECT_DELAY_MS,
                winnerId: 'host',
            });

            expect(component.gameEndReason()).toBe('Partie terminee');
            expect(notificationServiceStub.showSuccess).toHaveBeenCalledWith('Partie terminee', REDIRECT_DELAY_MS);

            jasmine.clock().tick(REDIRECT_DELAY_MS);
            expect(privateApi.navigateHome).toHaveBeenCalled();
        } finally {
            jasmine.clock().uninstall();
        }
    });
});

function createBoard(): Board {
    return {
        description: 'Board',
        grid: new Grid(Size.Small),
        mode: GameMode.Classic,
        name: 'Test',
        size: Size.Small,
    };
}

function createPartyContext(): PartyContext {
    return {
        debugMode: false,
        expectedPlayers: 2,
        gameId: 'game-test',
        partyId: 'party-test',
        player: createPlayer({ id: 'host', isOrganizer: true, name: 'Host', position: HOST_POSITION }),
    };
}

function createPlayer({
    id,
    isOrganizer,
    name,
    position,
}: {
    id: string;
    isOrganizer: boolean;
    name: string;
    position: GridCoord;
}): PartyPlayer {
    return {
        attributes: {
            avatar: `${name}.png`,
            dice: { attack: 'd6', defense: 'd4' },
            id,
            initialSpawn: position,
            isOrganizer,
            name,
            stats: { attack: PLAYER_SPEED, defense: PLAYER_SPEED, maxHealth: MAX_HEALTH, speed: PLAYER_SPEED },
        },
        state: {
            abandoned: false,
            actionLeft: 1,
            active: false,
            hasFlag: false,
            health: MAX_HEALTH,
            movementLeft: PLAYER_SPEED,
            position,
            spawn: position,
            team: null,
            victories: 0,
        },
    };
}

function createSnapshot(players: PartyPlayer[], phase: TurnPhase, combat?: CombatState): PartySnapshot {
    return {
        combat,
        debugMode: false,
        gameId: 'game-test',
        id: 'party-test',
        players,
        state: SessionState.Waiting,
        turn: {
            currentIndex: 0,
            order: players.map((player) => player.attributes.id),
            phase,
            preTurnRemainingSeconds: PRE_TURN_SECONDS,
            turnRemainingSeconds: TURN_SECONDS,
        },
        visibleSpawns: [],
    };
}

function createCombatState(p1Id: string, p2Id: string): CombatState {
    return {
        p1Id,
        p2Id,
        initiatorId: p1Id,
        combatTurn: 1,
        remainingSeconds: 10,
        posture: {
            p1: CombatPosture.None,
            p2: CombatPosture.None,
        },
        choices: {
            p1Submitted: false,
            p2Submitted: false,
        },
    };
}

function createCombatFeedback(p1Id: string, p2Id: string, winnerId: string | null, loserId: string | null): CombatFeedback {
    return {
        id: 1,
        p1Id,
        p2Id,
        result: {
            endedByAbandon: false,
            loserId,
            winnerId,
        },
    };
}

function getPrivateApi(component: GamePageComponent): GamePagePrivateApi {
    return component as unknown as GamePagePrivateApi;
}

class MockImage {
    complete = false;
    onerror: (() => void) | null = null;
    onload: (() => void) | null = null;

    set src(_value: string) {
        this.complete = true;
        setTimeout(() => this.onload?.());
    }
}
