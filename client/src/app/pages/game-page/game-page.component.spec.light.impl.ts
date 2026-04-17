import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { Grid } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { GamePageComponent } from '@app/pages/game-page/game-page.component';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { BoardConfigService } from '@app/services/board/board-config.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { SelectorService } from '@app/services/editor/selector.service';
import { MovementService } from '@app/services/game/movement.service';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { PartyService } from '@app/services/party/party.service';
import { PartyContext } from '@app/services/party/party.types';
import { GameSocketService } from '@app/services/socket/game-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { PartyPlayer, PartySnapshot, SessionState, TurnPhase } from '@common/party';

const TEST_PLAYER_ID = 'player-1';

const createBoard = (): Board => ({
    name: 'Board',
    description: 'Description',
    size: Size.Small,
    mode: GameMode.Classic,
    grid: new Grid(Size.Small),
});

describe('GamePageComponent', () => {
    let component: GamePageComponent;
    let fixture: ComponentFixture<GamePageComponent>;
    let gameSocketServiceStub: {
        leaveSession: jasmine.Spy;
        setInteractionAvailability: jasmine.Spy;
    };

    beforeEach(async () => {
        gameSocketServiceStub = {
            leaveSession: jasmine.createSpy('leaveSession'),
            setInteractionAvailability: jasmine.createSpy('setInteractionAvailability'),
        };
        const lobbyClientServiceStub = {
            connect: jasmine.createSpy('connect'),
            disconnect: jasmine.createSpy('disconnect'),
        };

        await TestBed.overrideComponent(GamePageComponent, {
            set: { template: '<div></div>' },
        })
            .configureTestingModule({
                imports: [GamePageComponent],
                providers: [
                    { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                    {
                        provide: AnimationPreloadService,
                        useValue: { preloadAnimationAsset: jasmine.createSpy('preloadAnimationAsset').and.returnValue(Promise.resolve()) },
                    },
                    { provide: BoardConfigService, useValue: { createBoard: () => createBoard() } },
                    {
                        provide: EditBoardService,
                        useValue: {
                            boardId: '',
                            getBoard: jasmine.createSpy('getBoard').and.returnValue(Promise.resolve(createBoard())),
                            getObjects: jasmine.createSpy('getObjects').and.returnValue({
                                spawn: [],
                                attackSanctuaries: [],
                                healthSanctuaries: [],
                            }),
                            objects: { spawn: [], attackSanctuaries: [], healthSanctuaries: [] },
                        },
                    },
                    { provide: GameSocketService, useValue: gameSocketServiceStub },
                    { provide: LobbyClientService, useValue: lobbyClientServiceStub },
                    { provide: MovementService, useValue: {} },
                    { provide: NotificationService, useValue: {} },
                    {
                        provide: PartyService,
                        useValue: {
                            context: signal<PartyContext | null>(null),
                            clearParty: jasmine.createSpy('clearParty'),
                        },
                    },
                    { provide: Router, useValue: { navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)) } },
                    { provide: SelectorService, useValue: {} },
                ],
            })
            .compileComponents();

        fixture = TestBed.createComponent(GamePageComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should default the right panel to the character tab', () => {
        expect(component.activePlayerPanelTab()).toBe('character');
    });

    it('should switch the right panel tab on demand', () => {
        component.selectPlayerPanelTab('players');

        expect(component.activePlayerPanelTab()).toBe('players');
    });

    it('onCellClick should allow door interaction when no player target is selected', () => {
        const board = createBoard();
        const player = {
            attributes: { id: TEST_PLAYER_ID, name: 'Athena', avatar: 'avatar.png' },
            state: {
                position: { row: 1, col: 1 },
                movementLeft: 3,
                actionLeft: 1,
                active: true,
                abandoned: false,
                buff: {
                    attack: {},
                    health: {},
                },
            },
        } as unknown as PartyPlayer;
        const snapshot = {
            id: 'party-1',
            gameId: 'game-1',
            mode: GameMode.Classic,
            state: SessionState.Started,
            players: [player],
            turn: {
                order: [TEST_PLAYER_ID],
                currentIndex: 0,
                phase: TurnPhase.Turn,
                preTurnRemainingSeconds: 0,
                turnRemainingSeconds: 20,
            },
            visibleSpawns: [],
            sanctuaries: [],
            debugMode: false,
        } as unknown as PartySnapshot;

        board.grid.cells[1][2].updateTexture('door-closed');
        component.board.set(board);
        component.snapshot.set(snapshot);
        component.player.set(player);
        component.activePlayer.set(player);
        component.actionPrimed.set(true);

        const reverseDoorSpy = spyOn(component as unknown as { reverseDoor: (cell: unknown) => void }, 'reverseDoor');

        component.onCellClick({ cell: board.grid.cells[1][2], event: new MouseEvent('click') });

        expect(reverseDoorSpy).toHaveBeenCalled();
    });

    it('should avoid re-emitting unchanged interaction availability', () => {
        const player = {
            attributes: { id: TEST_PLAYER_ID, name: 'Athena', avatar: 'avatar.png' },
            state: {
                position: { row: 1, col: 1 },
                movementLeft: 3,
                actionLeft: 1,
                active: true,
                abandoned: false,
                buff: {
                    attack: {},
                    health: {},
                },
            },
        } as unknown as PartyPlayer;
        const snapshot = {
            id: 'party-1',
            gameId: 'game-1',
            mode: GameMode.Classic,
            state: SessionState.Started,
            players: [player],
            turn: {
                order: [TEST_PLAYER_ID],
                currentIndex: 0,
                phase: TurnPhase.Turn,
                preTurnRemainingSeconds: 0,
                turnRemainingSeconds: 20,
            },
            visibleSpawns: [],
            sanctuaries: [],
            debugMode: false,
        } as unknown as PartySnapshot;

        component.snapshot.set(snapshot);
        component.player.set(player);
        component.activePlayer.set(player);
        (component as unknown as { partyId: { set: (value: string) => void } }).partyId.set('party-1');
        (component as unknown as { playerId: { set: (value: string) => void } }).playerId.set(TEST_PLAYER_ID);
        spyOn(component, 'isPlayerTurn').and.returnValue(true);
        spyOn(component as unknown as { canCurrentPlayerMove: (target: PartyPlayer) => boolean }, 'canCurrentPlayerMove').and.returnValue(true);
        spyOn(component as unknown as { canCurrentPlayerAct: (target: PartyPlayer) => boolean }, 'canCurrentPlayerAct').and.returnValue(true);

        (component as unknown as { publishInteractionAvailability: (target: PartyPlayer) => void }).publishInteractionAvailability(player);
        (component as unknown as { publishInteractionAvailability: (target: PartyPlayer) => void }).publishInteractionAvailability(player);

        expect(gameSocketServiceStub.setInteractionAvailability).toHaveBeenCalledTimes(1);
    });

    it('should emit interaction availability again when values change', () => {
        const player = {
            attributes: { id: TEST_PLAYER_ID, name: 'Athena', avatar: 'avatar.png' },
            state: {
                position: { row: 1, col: 1 },
                movementLeft: 3,
                actionLeft: 1,
                active: true,
                abandoned: false,
                buff: {
                    attack: {},
                    health: {},
                },
            },
        } as unknown as PartyPlayer;
        const snapshot = {
            id: 'party-1',
            gameId: 'game-1',
            mode: GameMode.Classic,
            state: SessionState.Started,
            players: [player],
            turn: {
                order: [TEST_PLAYER_ID],
                currentIndex: 0,
                phase: TurnPhase.Turn,
                preTurnRemainingSeconds: 0,
                turnRemainingSeconds: 20,
            },
            visibleSpawns: [],
            sanctuaries: [],
            debugMode: false,
        } as unknown as PartySnapshot;

        component.snapshot.set(snapshot);
        component.player.set(player);
        component.activePlayer.set(player);
        (component as unknown as { partyId: { set: (value: string) => void } }).partyId.set('party-1');
        (component as unknown as { playerId: { set: (value: string) => void } }).playerId.set(TEST_PLAYER_ID);
        spyOn(component, 'isPlayerTurn').and.returnValue(true);
        spyOn(component as unknown as { canCurrentPlayerMove: (target: PartyPlayer) => boolean }, 'canCurrentPlayerMove').and.returnValue(true);
        const canCurrentPlayerActSpy = spyOn(
            component as unknown as { canCurrentPlayerAct: (target: PartyPlayer) => boolean },
            'canCurrentPlayerAct',
        ).and.returnValue(true);

        (component as unknown as { publishInteractionAvailability: (target: PartyPlayer) => void }).publishInteractionAvailability(player);
        canCurrentPlayerActSpy.and.returnValue(false);
        (component as unknown as { publishInteractionAvailability: (target: PartyPlayer) => void }).publishInteractionAvailability(player);

        expect(gameSocketServiceStub.setInteractionAvailability).toHaveBeenCalledTimes(2);
        expect(gameSocketServiceStub.setInteractionAvailability).toHaveBeenCalledWith({
            partyId: 'party-1',
            playerId: TEST_PLAYER_ID,
            canMove: true,
            canAct: false,
        });
    });
});
