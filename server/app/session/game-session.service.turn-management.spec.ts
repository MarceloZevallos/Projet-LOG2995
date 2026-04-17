import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { SessionState, TurnPhase } from '@common/party';
import {
    advanceToTurnPhase,
    baseSpawns,
    INSPECT_OUTSIDE_COORD,
    makePlayer,
    ONE_STEP,
    ORIGIN,
    QUARTER_VISITED_PERCENTAGE,
    SPEED_4,
    SPEED_5,
    SPEED_6,
    SPEED_8,
    TWO_STEPS,
    WATER_TILE_COL,
    WATER_TILE_ROW,
} from './game-session.service.spec.helpers';

describe('GameSessionService turn and session management', () => {
    let service: GameSessionService;
    let sanctuaryService: SanctuaryService;

    beforeEach(() => {
        sanctuaryService = new SanctuaryService();
        service = new GameSessionService(sanctuaryService);
    });

    it('createSession and joinSession should assign unique spawns and visible active spawns', () => {
        const partyId = 'party-a';
        service.createSession(partyId, 'game-a', makePlayer('host', SPEED_6), baseSpawns);
        const joined = service.joinSession(partyId, makePlayer('p2', SPEED_5));
        expect(joined).toBeDefined();

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        expect(snapshot?.players.length).toBe(2);

        const uniqueSpawns = new Set(snapshot?.players.map((player) => `${player.state.spawn.row}:${player.state.spawn.col}`));
        expect(uniqueSpawns.size).toBe(2);
        expect(snapshot?.visibleSpawns.length).toBe(2);

        service.setPlayerActive(partyId, 'p2', false);
        const updated = service.getSnapshot(partyId);
        expect(updated?.visibleSpawns.length).toBe(1);
        expect(updated?.visibleSpawns[0]).toEqual(updated?.players.find((player) => player.attributes.id === 'host')?.state.spawn);
    });

    it('createSession and joinSession should initialize visited tile tracking from each spawn tile', () => {
        const partyId = 'party-visited-init';
        const grid = Array.from({ length: TWO_STEPS }, () => Array.from({ length: TWO_STEPS }, () => ORIGIN));
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(ORIGIN);

        try {
            const created = service.createSession(partyId, 'game-visited-init', makePlayer('host', SPEED_6), baseSpawns, grid);
            service.joinSession(partyId, makePlayer('p2', SPEED_5));

            expect(created.players[0].state.visitedTilesCount).toBe(ONE_STEP);
            expect(created.players[0].state.visitedTilesPercentage).toBe(QUARTER_VISITED_PERCENTAGE);

            const snapshot = service.getSnapshot(partyId);
            const guest = snapshot?.players.find((player) => player.attributes.id === 'p2');
            expect(guest?.state.visitedTilesCount).toBe(ONE_STEP);
            expect(guest?.state.visitedTilesPercentage).toBe(QUARTER_VISITED_PERCENTAGE);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('requestEndTurn should only work for current player during turn', () => {
        const partyId = 'party-d';
        service.createSession(partyId, 'game-d', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const started = service.getSnapshot(partyId);
        expect(started?.turn.phase).toBe(TurnPhase.Turn);
        const current = started?.turn.order[started.turn.currentIndex] ?? 'host';
        const other = current === 'host' ? 'p2' : 'host';

        expect(service.requestEndTurn(partyId, other)).toBeUndefined();

        const ended = service.requestEndTurn(partyId, current);
        expect(ended).toBeDefined();
        expect(ended?.turn.phase).toBe(TurnPhase.PreTurn);
        expect(ended?.turn.currentIndex).toBe(1);
    });

    it('setInteractionAvailability should auto-end current turn when no move and no action are possible', () => {
        const partyId = 'party-f';
        service.createSession(partyId, 'game-f', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const before = service.getSnapshot(partyId);
        expect(before?.turn.phase).toBe(TurnPhase.Turn);
        const current = before?.turn.order[before.turn.currentIndex] ?? 'host';

        const updated = service.setInteractionAvailability(partyId, current, false, false);
        expect(updated).toBeDefined();
        expect(updated?.turn.phase).toBe(TurnPhase.PreTurn);
        expect(updated?.turn.currentIndex).toBe(1);
    });

    it('inspectAt should return player info when occupied and tile info otherwise', () => {
        const partyId = 'party-e';
        const grid = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => 0));
        grid[WATER_TILE_ROW][WATER_TILE_COL] = 1;
        const created = service.createSession(partyId, 'game-e', makePlayer('host', SPEED_6), baseSpawns, grid);
        const hostPos = created.players[0].state.position;

        const inspectPlayer = service.inspectAt(partyId, hostPos.row, hostPos.col);
        expect(inspectPlayer?.kind).toBe('player');
        if (inspectPlayer?.kind === 'player') {
            expect(inspectPlayer.player.playerId).toBe('host');
            expect(inspectPlayer.player.name).toBe('host');
        }

        const inspectTile = service.inspectAt(partyId, INSPECT_OUTSIDE_COORD, INSPECT_OUTSIDE_COORD);
        expect(inspectTile?.kind).toBe('tile');
        if (inspectTile?.kind === 'tile') {
            expect(inspectTile.tile.row).toBe(INSPECT_OUTSIDE_COORD);
            expect(inspectTile.tile.col).toBe(INSPECT_OUTSIDE_COORD);
            expect(inspectTile.tile.movementCost).toBe(1);
        }

        const inspectWater = service.inspectAt(partyId, WATER_TILE_ROW, WATER_TILE_COL);
        expect(inspectWater?.kind).toBe('tile');
        if (inspectWater?.kind === 'tile') {
            expect(inspectWater.tile.movementCost).toBe(2);
            expect(inspectWater.tile.effect).toContain('Eau');
        }
    });

    it('leaveSession should disable debug mode when the organizer abandons', () => {
        const partyId = 'party-debug-leave';
        service.createSession(partyId, 'game-debug-leave', makePlayer('host', SPEED_6, true, true), baseSpawns);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));

        const toggled = service.toggleDebugMode(partyId, 'host');
        expect(toggled?.debugMode).toBe(true);

        const updated = service.leaveSession(partyId, 'host');
        expect(updated).toBeDefined();
        expect(updated?.debugMode).toBe(false);
        expect(updated?.state).toBe(SessionState.Finished);
        expect(updated?.endedWithoutWinner).toBe(true);
    });

    it('leaveSession should let the party continue for the others when the organizer abandons during the game', () => {
        const partyId = 'party-organizer-abandon-continues';
        service.createSession(partyId, 'game-organizer-abandon-continues', makePlayer('host', SPEED_6, true, true), baseSpawns);
        service.joinSession(partyId, makePlayer('guest', SPEED_5));
        service.joinSession(partyId, makePlayer('guest-2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);
        service.toggleDebugMode(partyId, 'host');

        const updated = service.leaveSession(partyId, 'host');

        expect(updated).toBeDefined();
        expect(updated?.debugMode).toBe(false);
        expect(updated?.state).toBe(SessionState.Started);
        expect(updated?.turn.phase).toBe(TurnPhase.PreTurn);
        expect(updated?.endedWithoutWinner).not.toBe(true);
    });
});
