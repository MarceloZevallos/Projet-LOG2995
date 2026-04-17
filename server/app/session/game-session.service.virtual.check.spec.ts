import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { CombatPosture, GameMode, TurnPhase } from '@common/party';
import { BuffType } from '@common/player';
import {
    advanceToTurnPhase,
    baseSpawns,
    makePlayer,
    makeVirtualPlayer,
    ONE_STEP,
    ORIGIN,
    SPEED_4,
    SPEED_5,
    SPEED_6,
    SPEED_8,
    THREE_STEPS,
    TWO_STEPS,
} from './game-session.service.spec.helpers';
import { TILE_DOOR_CLOSED_ID, TILE_DOOR_OPENED_ID, TILE_WALL_ID } from './game-session.utils';

describe('GameSessionService virtual players', () => {
    let service: GameSessionService;
    let sanctuaryService: SanctuaryService;

    beforeEach(() => {
        sanctuaryService = new SanctuaryService();
        service = new GameSessionService(sanctuaryService);
    });

    it('tickTurnState should let an aggressive virtual player use an adjacent attack sanctuary without getting stuck in buff phase', () => {
        const partyId = 'party-virtual-buff-adjacent';
        const sanctuaryPos = { row: ONE_STEP, col: ONE_STEP };
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession({
                partyId,
                gameId: `game-${partyId}`,
                mode: GameMode.Classic,
                host: makePlayer('host', SPEED_4),
                spawnPoints: [...baseSpawns],
                grid,
                objects: {
                    spawn: [...baseSpawns],
                    attackSanctuaries: [sanctuaryPos],
                    healthSanctuaries: [],
                },
                sanctuaries: [{ pos: sanctuaryPos, type: BuffType.Attack }],
                virtualPlayers: [makeVirtualPlayer('jv-1', SPEED_8, 'aggressive')],
            });
            service.startSession(partyId);
            advanceToTurnPhase(service, partyId);

            const snapshot = service.getSnapshot(partyId);
            const host = snapshot?.players.find((player) => player.attributes.id === 'host');
            const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
            expect(snapshot).toBeDefined();
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!snapshot || !host || !virtualPlayer) return;

            snapshot.turn.order = ['jv-1', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            virtualPlayer.state.active = true;
            host.state.active = false;
            virtualPlayer.state.position = { row: ONE_STEP, col: ORIGIN };
            virtualPlayer.state.actionLeft = ONE_STEP;
            host.state.position = { row: TWO_STEPS, col: TWO_STEPS };

            const beforeAttack = virtualPlayer.attributes.stats.attack;
            const updated = service.tickTurnState(partyId);
            const updatedVirtualPlayer = updated?.players.find((player) => player.attributes.id === 'jv-1');

            expect(updated?.turn.phase).toBe(TurnPhase.Turn);
            expect(updated?.buff?.pId).toBe('jv-1');
            expect(updated?.buff?.playerSubmitted).toBe(true);
            expect(updatedVirtualPlayer?.state.actionLeft).toBe(ORIGIN);
            expect(updatedVirtualPlayer?.attributes.stats.attack).toBe(beforeAttack + ONE_STEP);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should let a virtual player open an adjacent closed door', () => {
        const partyId = 'party-virtual-door-open';
        const doorPos = { row: ONE_STEP, col: ORIGIN };
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        grid[doorPos.col][doorPos.row] = TILE_DOOR_CLOSED_ID;
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                `game-${partyId}`,
                makePlayer('host', SPEED_4),
                baseSpawns,
                grid,
                [makeVirtualPlayer('jv-1', SPEED_8, 'aggressive')],
            );
            service.startSession(partyId);
            advanceToTurnPhase(service, partyId);

            const snapshot = service.getSnapshot(partyId);
            const host = snapshot?.players.find((player) => player.attributes.id === 'host');
            const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
            expect(snapshot).toBeDefined();
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!snapshot || !host || !virtualPlayer) return;

            snapshot.turn.order = ['jv-1', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            virtualPlayer.state.active = true;
            host.state.active = false;
            virtualPlayer.state.position = { row: ORIGIN, col: ORIGIN };
            host.state.position = { row: TWO_STEPS, col: ORIGIN };

            const updated = service.tickTurnState(partyId);

            expect(updated?.players.find((player) => player.attributes.id === 'jv-1')?.state.position).toEqual({ row: ORIGIN, col: ORIGIN });
            expect(service.getTileType(partyId, doorPos)).toBe(TILE_DOOR_OPENED_ID);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should approach and open a blocking closed door before continuing movement', () => {
        const partyId = 'party-virtual-door-approach-and-open';
        const gridSize = 5;
        const doorPos = { row: TWO_STEPS, col: ONE_STEP };
        const grid = Array.from({ length: gridSize }, () => Array.from({ length: gridSize }, () => TILE_WALL_ID));
        const corridor: { row: number; col: number }[] = [
            { row: ORIGIN, col: ONE_STEP },
            { row: ONE_STEP, col: ONE_STEP },
            { row: TWO_STEPS, col: ONE_STEP },
            { row: THREE_STEPS, col: ONE_STEP },
            { row: 4, col: ONE_STEP },
        ];
        for (const coord of corridor) {
            grid[coord.col][coord.row] = ORIGIN;
        }
        grid[doorPos.col][doorPos.row] = TILE_DOOR_CLOSED_ID;

        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                `game-${partyId}`,
                makePlayer('host', SPEED_4),
                baseSpawns,
                grid,
                [makeVirtualPlayer('jv-1', SPEED_8, 'aggressive')],
            );
            service.startSession(partyId);
            advanceToTurnPhase(service, partyId);

            const snapshot = expectDefined(service.getSnapshot(partyId));
            const host = getPlayerById(snapshot, 'host');
            const virtualPlayer = getPlayerById(snapshot, 'jv-1');

            snapshot.turn.order = ['jv-1', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            virtualPlayer.state.active = true;
            host.state.active = false;
            virtualPlayer.state.position = { row: ORIGIN, col: ONE_STEP };
            host.state.position = { row: 4, col: ONE_STEP };

            const firstTick = expectDefined(service.tickTurnState(partyId));
            const firstVirtualPosition = getPlayerById(firstTick, 'jv-1').state.position;
            expect(firstTick.turn.phase).toBe(TurnPhase.Turn);
            expect(firstVirtualPosition).toEqual({ row: ONE_STEP, col: ONE_STEP });

            const secondTick = expectDefined(service.tickTurnState(partyId));
            const secondVirtualPosition = getPlayerById(secondTick, 'jv-1').state.position;
            expect(secondTick.turn.phase).toBe(TurnPhase.Turn);
            expect(secondVirtualPosition).toEqual({ row: ONE_STEP, col: ONE_STEP });
            expect(service.getTileType(partyId, doorPos)).toBe(TILE_DOOR_OPENED_ID);

            const thirdTick = expectDefined(service.tickTurnState(partyId));
            const thirdVirtualPosition = getPlayerById(thirdTick, 'jv-1').state.position;
            expect(thirdTick.turn.phase).toBe(TurnPhase.Turn);
            expect(thirdVirtualPosition).toEqual({ row: TWO_STEPS, col: ONE_STEP });
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should let another virtual player move through a door opened by the previous virtual player', () => {
        const partyId = 'party-virtual-door-shared';
        const FOUR_STEPS = TWO_STEPS + TWO_STEPS;
        const FIVE_STEPS = FOUR_STEPS + ONE_STEP;
        const corridorCol = ONE_STEP;
        const doorPos = { row: TWO_STEPS, col: corridorCol };
        const grid = Array.from({ length: FIVE_STEPS }, () => Array.from({ length: FIVE_STEPS }, () => TILE_WALL_ID));
        for (let row = ORIGIN; row <= FOUR_STEPS; row++) {
            grid[corridorCol][row] = ORIGIN;
        }
        grid[doorPos.col][doorPos.row] = TILE_DOOR_CLOSED_ID;

        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                `game-${partyId}`,
                makePlayer('host', SPEED_4),
                baseSpawns,
                grid,
                [
                    makeVirtualPlayer('jv-1', SPEED_8, 'aggressive'),
                    makeVirtualPlayer('jv-2', SPEED_8, 'aggressive'),
                ],
            );
            service.startSession(partyId);
            advanceToTurnPhase(service, partyId);

            const snapshot = expectDefined(service.getSnapshot(partyId));
            const host = getPlayerById(snapshot, 'host');
            const opener = getPlayerById(snapshot, 'jv-1');
            const walker = getPlayerById(snapshot, 'jv-2');

            snapshot.turn.order = ['jv-1', 'jv-2', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            opener.state.active = true;
            walker.state.active = false;
            host.state.active = false;
            opener.state.position = { row: ONE_STEP, col: corridorCol };
            opener.state.movementLeft = ORIGIN;
            walker.state.position = { row: FOUR_STEPS, col: corridorCol };
            host.state.position = { row: ORIGIN, col: corridorCol };

            const openerTick = expectDefined(service.tickTurnState(partyId));
            expect(openerTick.turn.currentIndex).toBe(ONE_STEP);
            expect(service.getTileType(partyId, doorPos)).toBe(TILE_DOOR_OPENED_ID);

            const walkerTurnSnapshot = expectDefined(service.getSnapshot(partyId));
            walkerTurnSnapshot.turn.phase = TurnPhase.Turn;
            walkerTurnSnapshot.turn.preTurnRemainingSeconds = ORIGIN;

            const walkerFirstTick = expectDefined(service.tickTurnState(partyId));
            const walkerFirstPos = getPlayerById(walkerFirstTick, 'jv-2').state.position;
            expect(walkerFirstPos).toEqual({ row: THREE_STEPS, col: corridorCol });

            const walkerSecondTick = expectDefined(service.tickTurnState(partyId));
            const walkerSecondPos = getPlayerById(walkerSecondTick, 'jv-2').state.position;
            expect(walkerSecondPos).toEqual({ row: TWO_STEPS, col: corridorCol });
            expect(service.getTileType(partyId, doorPos)).toBe(TILE_DOOR_OPENED_ID);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should let a defensive virtual player auto-submit a defensive posture', () => {
        const partyId = 'party-a-virtual-defensive-combat';
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                'game-a-virtual-defensive-combat',
                makePlayer('host', SPEED_8),
                baseSpawns,
                [],
                [makeVirtualPlayer('jv-1', SPEED_4, 'defensive')],
            );
            service.startSession(partyId);
            advanceToTurnPhase(service, partyId);

            const snapshot = service.getSnapshot(partyId);
            const host = snapshot?.players.find((player) => player.attributes.id === 'host');
            const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!host || !virtualPlayer) return;

            host.state.position = { row: ORIGIN, col: ORIGIN };
            virtualPlayer.state.position = { row: ORIGIN, col: ONE_STEP };
            service.executeAttack(partyId, host.attributes.id, virtualPlayer.attributes.id);

            const updated = service.tickTurnState(partyId);

            expect(updated?.combat?.posture.p2).toBe(CombatPosture.Defensive);
            expect(updated?.combat?.choices.p2Submitted).toBe(true);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('leaveSession should ignore abandon requests targeting a virtual player', () => {
        const partyId = 'party-virtual-no-abandon';
        service.createSession(
            partyId,
            'game-virtual-no-abandon',
            makePlayer('host', SPEED_6, true, true),
            baseSpawns,
            [],
            [makeVirtualPlayer('jv-1', SPEED_5, 'aggressive')],
        );

        const updated = service.leaveSession(partyId, 'jv-1');
        const virtualPlayer = updated?.players.find((player) => player.attributes.id === 'jv-1');

        expect(updated).toBeDefined();
        expect(virtualPlayer?.state.abandoned).toBe(false);
    });
});

function expectDefined<T>(value: T | null | undefined): T {
    expect(value).toBeDefined();
    if (value === null || value === undefined) {
        throw new Error('Expected value to be defined');
    }

    return value;
}

function getPlayerById<T extends { attributes: { id: string } }>(snapshot: { players: T[] }, playerId: string): T {
    return expectDefined(snapshot.players.find((player) => player.attributes.id === playerId));
}
