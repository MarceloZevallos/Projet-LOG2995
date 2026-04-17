import { TICK_INTERVAL_MS } from '@app/constants/game.constants';
import { GameSessionService } from '@app/session/game-session.service';
import { GameMode, PartyPlayer, PartySnapshot, SessionState, TurnPhase } from '@common/party';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { GameGateway } from './game.gateway';
import { GameEvents } from './game.gateway.events';

const HOST_POSITION = { row: 0, col: 0 };
const GUEST_POSITION = { row: 0, col: 1 };
const DOOR_OPENED_TILE_ID = 5;

interface GatewayPrivateApi {
    socketSessions: Map<string, { partyId: string; playerId: string }>;
}

const makePlayer = (id: string, position: { row: number; col: number }, active = false, isOrganizer = false): PartyPlayer => ({
    attributes: {
        id,
        name: id,
        avatar: `${id}.png`,
        isOrganizer,
        stats: {
            maxHealth: 6,
            speed: 4,
            attack: 4,
            defense: 4,
        },
        dice: {
            attack: 'D4',
            defense: 'D6',
        },
        initialSpawn: { ...position },
    },
    state: {
        abandoned: false,
        actionLeft: 1,
        active,
        carriedFlag: undefined,
        health: 6,
        movementLeft: 4,
        position: { ...position },
        spawn: { ...position },
        team: null,
        victories: 0,
        buff: {
            attack: {},
            health: {},
        },
    },
});

const makeSnapshot = (players: PartyPlayer[], phase: TurnPhase, currentIndex: number): PartySnapshot => ({
    sanctuaries: [],
    id: 'party-1',
    gameId: 'game-1',
    mode: GameMode.Classic,
    state: SessionState.Started,
    players,
    visibleSpawns: players.map((player) => ({ ...player.state.spawn })),
    debugMode: false,
    flag: undefined,
    turn: {
        order: players.map((player) => player.attributes.id),
        currentIndex,
        phase,
        preTurnRemainingSeconds: 0,
        turnRemainingSeconds: 30,
    },
});

function registerSocket(gatewayApi: GatewayPrivateApi, socketId: string, partyId: string, playerId: string): void {
    gatewayApi.socketSessions.set(socketId, { partyId, playerId });
}

describe('GameGateway', () => {
    let gateway: GameGateway;
    let sessions: jest.Mocked<GameSessionService>;
    let roomEmitter: { emit: jest.Mock };
    let mockServer: { emit: jest.Mock; to: jest.Mock };
    let gatewayInternals: GatewayPrivateApi & { startTicker: (partyId: string) => void; stopTicker: (partyId: string) => void };

    beforeEach(async () => {
        jest.useFakeTimers();
        roomEmitter = { emit: jest.fn() };
        mockServer = {
            emit: jest.fn(),
            to: jest.fn().mockReturnValue(roomEmitter),
        };

        const module = await Test.createTestingModule({
            providers: [
                GameGateway,
                {
                    provide: Logger,
                    useValue: { log: jest.fn(), warn: jest.fn() },
                },
                {
                    provide: GameSessionService,
                    useValue: {
                        chooseCombatPosture: jest.fn(),
                        closeSession: jest.fn(),
                        completeCombatRoundAnimation: jest.fn(),
                        createSession: jest.fn(),
                        drainPendingTileUpdates: jest.fn().mockReturnValue([]),
                        executeAttack: jest.fn(),
                        getSnapshot: jest.fn(),
                        getTileType: jest.fn(),
                        getWinner: jest.fn(),
                        inspectAt: jest.fn(),
                        joinSession: jest.fn(),
                        leaveSession: jest.fn(),
                        movePlayer: jest.fn(),
                        reverseDoor: jest.fn(),
                        requestEndTurn: jest.fn(),
                        setInteractionAvailability: jest.fn(),
                        setPlayerActive: jest.fn(),
                        startSession: jest.fn(),
                        tickTurnState: jest.fn(),
                        toggleDebugMode: jest.fn(),
                    },
                },
            ],
        }).compile();

        gateway = module.get(GameGateway);
        sessions = module.get(GameSessionService) as jest.Mocked<GameSessionService>;
        Object.defineProperty(gateway, 'server', { value: mockServer as unknown as Server });
        gatewayInternals = gateway as unknown as GatewayPrivateApi & {
            startTicker: (partyId: string) => void;
            stopTicker: (partyId: string) => void;
        };
    });

    afterEach(() => {
        gatewayInternals.stopTicker('party-1');
        jest.runOnlyPendingTimers();
        jest.useRealTimers();
    });

    it('should emit SessionUpdated when a tick changes player positions outside combat', () => {
        const previousSnapshot = makeSnapshot(
            [makePlayer('jv-1', HOST_POSITION, true), makePlayer('host', { row: 0, col: 2 })],
            TurnPhase.Turn,
            0,
        );
        const nextSnapshot = makeSnapshot(
            [makePlayer('jv-1', { row: 0, col: 1 }), makePlayer('host', { row: 0, col: 2 }, true)],
            TurnPhase.PreTurn,
            1,
        );

        sessions.getSnapshot.mockReturnValue(previousSnapshot);
        sessions.tickTurnState.mockReturnValue(nextSnapshot);

        gatewayInternals.startTicker('party-1');
        jest.advanceTimersByTime(TICK_INTERVAL_MS);

        expect(roomEmitter.emit).toHaveBeenCalledWith(GameEvents.SessionUpdated, nextSnapshot);
        expect(roomEmitter.emit).not.toHaveBeenCalledWith(GameEvents.TimerTick, nextSnapshot.turn);
    });

    it('should emit TimerTick when a tick only changes the countdown', () => {
        const snapshot = makeSnapshot(
            [makePlayer('host', HOST_POSITION, true, true), makePlayer('guest', GUEST_POSITION)],
            TurnPhase.Turn,
            0,
        );
        const nextSnapshot = {
            ...snapshot,
            turn: {
                ...snapshot.turn,
                turnRemainingSeconds: 29,
            },
        };

        sessions.getSnapshot.mockReturnValue(snapshot);
        sessions.tickTurnState.mockReturnValue(nextSnapshot);

        gatewayInternals.startTicker('party-1');
        jest.advanceTimersByTime(TICK_INTERVAL_MS);

        expect(roomEmitter.emit).toHaveBeenCalledWith(GameEvents.TimerTick, nextSnapshot.turn);
        expect(roomEmitter.emit).not.toHaveBeenCalledWith(GameEvents.SessionUpdated, nextSnapshot);
    });

    it('should emit TileUpdated during ticker processing when a virtual turn toggles a door', () => {
        const snapshot = makeSnapshot(
            [makePlayer('jv-1', HOST_POSITION, true), makePlayer('host', GUEST_POSITION)],
            TurnPhase.Turn,
            0,
        );
        const changedDoor = { row: 1, col: 0 };

        sessions.getSnapshot.mockReturnValue(snapshot);
        sessions.tickTurnState.mockReturnValue(snapshot);
        sessions.drainPendingTileUpdates.mockReturnValue([changedDoor]);
        sessions.getTileType.mockReturnValue(DOOR_OPENED_TILE_ID);

        gatewayInternals.startTicker('party-1');
        jest.advanceTimersByTime(TICK_INTERVAL_MS);

        expect(roomEmitter.emit).toHaveBeenCalledWith(GameEvents.TileUpdated, {
            partyId: 'party-1',
            pos: changedDoor,
            tileId: DOOR_OPENED_TILE_ID,
        });
        expect(roomEmitter.emit).toHaveBeenCalledWith(GameEvents.TimerTick, snapshot.turn);
    });

    it('should leave a session from an unload request and clear the registered player socket', () => {
        const snapshot = makeSnapshot([makePlayer('host', HOST_POSITION, true, true)], TurnPhase.Turn, 0);
        registerSocket(gatewayInternals, 'socket-1', 'party-1', 'host');
        sessions.leaveSession.mockReturnValue(snapshot);

        const result = gateway.leaveSessionExternally('party-1', 'host');

        expect(result).toBe(snapshot);
        expect(sessions.leaveSession).toHaveBeenCalledWith('party-1', 'host');
        expect(gatewayInternals.socketSessions.has('socket-1')).toBe(false);
        expect(roomEmitter.emit).toHaveBeenCalledWith(GameEvents.SessionUpdated, snapshot);
    });

    it('should register host socket on createSession', () => {
        const host = makePlayer('host', HOST_POSITION, false, true);
        const snapshot = makeSnapshot([host], TurnPhase.PreTurn, 0);
        sessions.createSession.mockReturnValue(snapshot);

        const socket = {
            id: 'host-socket',
            join: jest.fn(),
            leave: jest.fn(),
        } as unknown as Socket;

        gateway.createSession(socket, {
            sanctuaries: [],
            partyId: 'party-1',
            gameId: 'game-1',
            mode: GameMode.Classic,
            host,
            virtualPlayers: [],
            spawnPoints: [HOST_POSITION, GUEST_POSITION],
            grid: [],
            objects: {
                spawn: [HOST_POSITION, GUEST_POSITION],
                attackSanctuaries: [],
                healthSanctuaries: [],
            },
        });

        expect(gatewayInternals.socketSessions.get('host-socket')).toEqual({ partyId: 'party-1', playerId: 'host' });
    });
});
