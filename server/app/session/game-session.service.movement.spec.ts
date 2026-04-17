import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { TurnPhase } from '@common/party';
import {
    advanceToTurnPhase,
    baseSpawns,
    createLoggerMock,
    HALF_VISITED_PERCENTAGE,
    makePlayer,
    ONE_STEP,
    ORIGIN,
    SPEED_5,
    SPEED_6,
    THREE_STEPS,
    TWO_STEPS,
} from './game-session.service.spec.helpers';
import { TILE_DOOR_CLOSED_ID, TILE_DOOR_OPENED_ID } from './game-session.utils';

describe('GameSessionService movement and debug mode', () => {
    let service: GameSessionService;
    let sanctuaryServiceMock: jest.Mocked<SanctuaryService>;

    beforeEach(() => {
        sanctuaryServiceMock = {
            getSanctuary: jest.fn(),
            claimSanctuary: jest.fn(),
            removePlayerFromSanctuary: jest.fn(),
        } as unknown as jest.Mocked<SanctuaryService>;
        service = new GameSessionService(sanctuaryServiceMock);
    });

    it('movePlayer should reject a debug teleport onto an occupied tile', () => {
        const partyId = 'party-debug-move';
        service.createSession(partyId, 'game-debug-move', makePlayer('host', SPEED_6, true, true), baseSpawns);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');
        expect(host).toBeDefined();
        expect(guest).toBeDefined();
        if (!host || !guest) return;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        guest.state.position = { row: ORIGIN, col: ONE_STEP };
        service.toggleDebugMode(partyId, 'host');

        const moved = service.movePlayer(partyId, host.attributes.id, { row: ORIGIN, col: ONE_STEP }, true, createLoggerMock());
        expect(moved).toBeUndefined();
        expect(host.state.position).toEqual({ row: ORIGIN, col: ORIGIN });
    });

    it('movePlayer should reject a debug teleport outside the current player turn', () => {
        const partyId = 'party-debug-not-turn';
        service.createSession(partyId, 'game-debug-not-turn', makePlayer('host', SPEED_6, true, true), baseSpawns);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');
        expect(host).toBeDefined();
        expect(guest).toBeDefined();
        if (!snapshot || !host || !guest) return;

        snapshot.turn.order = ['guest', 'host'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        guest.state.position = { row: ORIGIN, col: ONE_STEP };
        host.state.active = false;
        guest.state.active = true;
        service.toggleDebugMode(partyId, 'host');

        const moved = service.movePlayer(partyId, host.attributes.id, { row: ONE_STEP, col: ONE_STEP }, true, createLoggerMock());

        expect(moved).toBeUndefined();
        expect(host.state.position).not.toEqual({ row: ONE_STEP, col: ONE_STEP });
    });

    it('movePlayer should allow a debug teleport without spending movement points', () => {
        const partyId = 'party-debug-free-move';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        service.createSession(partyId, 'game-debug-free-move', makePlayer('host', SPEED_6, true, true), baseSpawns, grid);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');
        expect(host).toBeDefined();
        expect(guest).toBeDefined();
        if (!snapshot || !host || !guest) return;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        host.state.movementLeft = SPEED_6;
        guest.state.position = { row: TWO_STEPS, col: TWO_STEPS };
        snapshot.turn.order = ['host', 'guest'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;
        host.state.active = true;
        guest.state.active = false;
        service.toggleDebugMode(partyId, 'host');

        const moved = service.movePlayer(partyId, host.attributes.id, { row: ONE_STEP, col: ONE_STEP }, true, createLoggerMock());

        expect(moved?.players.find((player) => player.attributes.id === 'host')?.state.position).toEqual({ row: ONE_STEP, col: ONE_STEP });
        expect(moved?.players.find((player) => player.attributes.id === 'host')?.state.movementLeft).toBe(SPEED_6);
    });

    it('movePlayer should auto-end the turn after a debug teleport when the player has no movement or action left', () => {
        const partyId = 'party-debug-auto-end-turn';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        service.createSession(partyId, 'game-debug-auto-end-turn', makePlayer('host', SPEED_6, true, true), baseSpawns, grid);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');
        expect(host).toBeDefined();
        expect(guest).toBeDefined();
        if (!snapshot || !host || !guest) return;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        host.state.movementLeft = ORIGIN;
        host.state.actionLeft = ORIGIN;
        guest.state.position = { row: TWO_STEPS, col: TWO_STEPS };
        snapshot.turn.order = ['host', 'guest'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;
        host.state.active = true;
        guest.state.active = false;
        service.toggleDebugMode(partyId, 'host');

        const moved = service.movePlayer(partyId, host.attributes.id, { row: ONE_STEP, col: ONE_STEP }, true, createLoggerMock());

        expect(moved?.players.find((player) => player.attributes.id === 'host')?.state.position).toEqual({ row: ONE_STEP, col: ONE_STEP });
        expect(moved?.turn.phase).toBe(TurnPhase.PreTurn);
        expect(moved?.turn.currentIndex).toBe(ONE_STEP);
        expect(moved?.players.find((player) => player.attributes.id === 'guest')?.state.active).toBe(true);
    });

    it('tickTurnState should keep decreasing the turn timer in debug mode', () => {
        const partyId = 'party-debug-timer';
        service.createSession(partyId, 'game-debug-timer', makePlayer('host', SPEED_6, true, true), baseSpawns);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);
        service.toggleDebugMode(partyId, 'host');

        const beforeSeconds = service.getSnapshot(partyId)?.turn.turnRemainingSeconds ?? 0;
        const updated = service.tickTurnState(partyId);

        expect(updated?.turn.phase).toBe(TurnPhase.Turn);
        expect(updated?.turn.turnRemainingSeconds).toBe(beforeSeconds - 1);
    });

    it('movePlayer should auto-end the turn when the player has no movement or action left', () => {
        const partyId = 'party-auto-end-turn';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => 0));
        service.createSession(partyId, 'game-auto-end-turn', makePlayer('host', SPEED_6), baseSpawns, grid);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');
        expect(host).toBeDefined();
        expect(guest).toBeDefined();
        if (!snapshot || !host || !guest) return;

        host.state.active = true;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        host.state.movementLeft = ONE_STEP;
        host.state.actionLeft = ORIGIN;
        guest.state.position = { row: TWO_STEPS, col: TWO_STEPS };
        snapshot.turn.order = ['host', 'guest'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;

        const updated = service.movePlayer(partyId, 'host', { row: ONE_STEP, col: ORIGIN }, false, createLoggerMock());

        expect(updated?.turn.phase).toBe(TurnPhase.PreTurn);
        expect(updated?.turn.currentIndex).toBe(ONE_STEP);
        expect(updated?.players.find((player) => player.attributes.id === 'host')?.state.position).toEqual({ row: ONE_STEP, col: ORIGIN });
        expect(updated?.players.find((player) => player.attributes.id === 'guest')?.state.active).toBe(true);
    });

    it('movePlayer should update the visited tile percentage without double-counting revisited tiles', () => {
        const partyId = 'party-visited-move';
        const grid = Array.from({ length: TWO_STEPS }, () => Array.from({ length: TWO_STEPS }, () => ORIGIN));
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(ORIGIN);

        try {
            service.createSession(partyId, 'game-visited-move', makePlayer('host', SPEED_6), baseSpawns, grid);
            service.joinSession(partyId, makePlayer('guest', SPEED_5));
            service.startSession(partyId);
            advanceToTurnPhase(service, partyId);

            const snapshot = service.getSnapshot(partyId);
            const host = snapshot?.players.find((player) => player.attributes.id === 'host');
            const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');
            expect(host).toBeDefined();
            expect(guest).toBeDefined();
            if (!snapshot || !host || !guest) return;

            host.state.active = true;
            host.state.position = { row: ORIGIN, col: ORIGIN };
            host.state.movementLeft = SPEED_6;
            guest.state.position = { row: ONE_STEP, col: ONE_STEP };
            snapshot.turn.order = ['host', 'guest'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;

            service.movePlayer(partyId, 'host', { row: ONE_STEP, col: ORIGIN }, false, createLoggerMock());
            expect(host.state.visitedTilesCount).toBe(TWO_STEPS);
            expect(host.state.visitedTilesPercentage).toBe(HALF_VISITED_PERCENTAGE);

            service.movePlayer(partyId, 'host', { row: ORIGIN, col: ORIGIN }, false, createLoggerMock());
            expect(host.state.visitedTilesCount).toBe(TWO_STEPS);
            expect(host.state.visitedTilesPercentage).toBe(HALF_VISITED_PERCENTAGE);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('movePlayer should not allow moving on a closed door', () => {
        const partyId = 'testing';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        grid[ORIGIN][ONE_STEP] = TILE_DOOR_CLOSED_ID;

        service.createSession(partyId, 'testing game', makePlayer('host', SPEED_6), baseSpawns, grid);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');

        expect(host).toBeDefined();
        expect(guest).toBeDefined();

        if (!snapshot || !host || !guest) return;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        host.state.movementLeft = SPEED_6;
        host.state.actionLeft = ONE_STEP;
        host.state.active = true;

        guest.state.position = { row: TWO_STEPS, col: TWO_STEPS };
        guest.state.active = false;

        snapshot.turn.order = ['host', 'guest'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;

        const moved = service.movePlayer(partyId, 'host', { row: ONE_STEP, col: ORIGIN }, false, createLoggerMock());
        expect(moved).toBeUndefined();
        expect(host.state.position).toEqual({ row: ORIGIN, col: ORIGIN });
        expect(host.state.movementLeft).toBe(SPEED_6);
    });

    it('movePlayer should use one mouvement when moving on an opened door', () => {

        const partyId = 'testing again';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        grid[ORIGIN][ONE_STEP] = TILE_DOOR_OPENED_ID;

        service.createSession(partyId, 'testing again game', makePlayer('host', SPEED_6), baseSpawns, grid);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');
        expect(host).toBeDefined();
        expect(guest).toBeDefined();

        if (!snapshot || !host || !guest) return;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        host.state.movementLeft = TWO_STEPS;
        host.state.actionLeft = ONE_STEP;
        host.state.active = true;

        guest.state.position = { row: TWO_STEPS, col: TWO_STEPS };
        guest.state.active = false;

        snapshot.turn.order = ['host', 'guest'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;

        const moved = service.movePlayer(partyId, 'host', { row: ONE_STEP, col: ORIGIN }, false, createLoggerMock());
        expect(moved).toBeDefined();
        expect(host.state.position).toEqual({ row: ONE_STEP, col: ORIGIN });
        expect(host.state.movementLeft).toBe(ONE_STEP);
    });
});
