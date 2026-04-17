import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { GameMode, TurnPhase } from '@common/party';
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

describe('GameSessionService virtual players', () => {
    let service: GameSessionService;
    let sanctuaryService: SanctuaryService;

    beforeEach(() => {
        sanctuaryService = new SanctuaryService();
        service = new GameSessionService(sanctuaryService);
    });

    it('createSession should include the provided virtual players immediately in the waiting session', () => {
        const partyId = 'party-a-virtual';
        const created = service.createSession(
            partyId,
            'game-a-virtual',
            makePlayer('host', SPEED_6),
            baseSpawns,
            [],
            [makePlayer('jv-1', SPEED_5, false)],
        );

        expect(created.players.map((player) => player.attributes.id)).toEqual(['host', 'jv-1']);
        expect(created.turn.order).toEqual(['host', 'jv-1']);

        const uniqueSpawns = new Set(created.players.map((player) => `${player.state.spawn.row}:${player.state.spawn.col}`));
        expect(uniqueSpawns.size).toBe(2);
    });

    it('tickTurnState should move an aggressive virtual player one case at a time after its delay', () => {
        const partyId = 'party-a-virtual-aggressive';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                'game-a-virtual-aggressive',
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
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!host || !virtualPlayer) return;

            virtualPlayer.state.position = { row: ORIGIN, col: ORIGIN };
            host.state.position = { row: ORIGIN, col: TWO_STEPS };

            const updated = service.tickTurnState(partyId);

            const updatedVirtualPlayer = updated?.players.find((player) => player.attributes.id === 'jv-1');
            expect(updated?.turn.phase).toBe(TurnPhase.Turn);
            expect(updated?.combat).toBeUndefined();
            expect(updatedVirtualPlayer?.state.position).toBeDefined();
            if (!updatedVirtualPlayer?.state.position) return;

            expect(
                Math.abs(updatedVirtualPlayer.state.position.row - ORIGIN)
                + Math.abs(updatedVirtualPlayer.state.position.col - ORIGIN),
            ).toBe(ONE_STEP);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should keep decreasing the turn timer while a virtual player acts', () => {
        const partyId = 'party-a-virtual-timer-decrease';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                'game-a-virtual-timer-decrease',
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
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!snapshot || !host || !virtualPlayer) return;

            virtualPlayer.state.position = { row: ORIGIN, col: ORIGIN };
            host.state.position = { row: ORIGIN, col: TWO_STEPS };

            const beforeSeconds = snapshot.turn.turnRemainingSeconds;
            const updated = service.tickTurnState(partyId);
            const updatedVirtualPlayer = updated?.players.find((player) => player.attributes.id === 'jv-1');
            expect(updated?.turn.phase).toBe(TurnPhase.Turn);
            expect(updatedVirtualPlayer?.state.position).toBeDefined();
            expect(updated?.turn.turnRemainingSeconds).toBe(beforeSeconds - 1);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should start combat when an aggressive virtual player is adjacent in classic mode', () => {
        const partyId = 'party-a-virtual-classic-combat';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                'game-a-virtual-classic-combat',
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
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!snapshot || !host || !virtualPlayer) return;

            snapshot.turn.order = ['jv-1', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            virtualPlayer.state.active = true;
            host.state.active = false;
            virtualPlayer.state.position = { row: ORIGIN, col: ORIGIN };
            host.state.position = { row: ORIGIN, col: ONE_STEP };
            virtualPlayer.state.actionLeft = ONE_STEP;

            const updated = service.tickTurnState(partyId);

            expect(updated?.turn.phase).toBe(TurnPhase.Combat);
            expect(updated?.combat?.p1Id).toBe('jv-1');
            expect(updated?.combat?.p2Id).toBe('host');
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should let a virtual player move on the next tick after auto-submitting a sanctuary buff in classic mode', () => {
        const partyId = 'party-virtual-buff-then-move';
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
            host.state.position = { row: ORIGIN, col: TWO_STEPS };

            const first = service.tickTurnState(partyId);
            const firstVirtualPlayer = first?.players.find((player) => player.attributes.id === 'jv-1');
            expect(first?.turn.phase).toBe(TurnPhase.Turn);
            expect(firstVirtualPlayer).toBeDefined();
            if (!firstVirtualPlayer) return;
            const firstPosition = { ...firstVirtualPlayer.state.position };

            const second = service.tickTurnState(partyId);
            const secondVirtualPlayer = second?.players.find((player) => player.attributes.id === 'jv-1');
            expect(second?.turn.phase).toBe(TurnPhase.Turn);
            expect(secondVirtualPlayer).toBeDefined();
            if (!secondVirtualPlayer) return;

            const travelDistance = Math.abs(secondVirtualPlayer.state.position.row - firstPosition.row)
                + Math.abs(secondVirtualPlayer.state.position.col - firstPosition.col);
            expect(travelDistance).toBe(ONE_STEP);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should route around sanctuary tiles after a virtual player uses a sanctuary buff', () => {
        const partyId = 'party-virtual-buff-route-around-sanctuary';
        const sanctuaryPos = { row: ONE_STEP, col: ONE_STEP };
        const gridSize = 5;
        const grid = Array.from({ length: gridSize }, () => Array.from({ length: gridSize }, () => ORIGIN));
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
            host.state.position = { row: ONE_STEP, col: THREE_STEPS };

            const firstTick = service.tickTurnState(partyId);
            const firstVirtualPosition = firstTick?.players.find((player) => player.attributes.id === 'jv-1')?.state.position;
            expect(firstTick?.turn.phase).toBe(TurnPhase.Turn);
            expect(firstVirtualPosition).toEqual({ row: ONE_STEP, col: ORIGIN });

            const secondTick = service.tickTurnState(partyId);
            const secondVirtualPosition = secondTick?.players.find((player) => player.attributes.id === 'jv-1')?.state.position;
            expect(secondTick?.turn.phase).toBe(TurnPhase.Turn);
            expect(secondVirtualPosition).toBeDefined();
            if (!secondVirtualPosition) return;

            expect(secondVirtualPosition).not.toEqual({ row: ONE_STEP, col: ORIGIN });
            expect(secondVirtualPosition).not.toEqual({ row: ONE_STEP, col: ONE_STEP });
            expect(secondVirtualPosition).not.toEqual({ row: TWO_STEPS, col: ONE_STEP });
            expect(secondVirtualPosition).not.toEqual({ row: ONE_STEP, col: TWO_STEPS });
            expect(secondVirtualPosition).not.toEqual({ row: TWO_STEPS, col: TWO_STEPS });
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should advance to the next player when a virtual player cannot move or act in classic mode', () => {
        const partyId = 'party-a-virtual-classic-auto-end';
        const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                'game-a-virtual-classic-auto-end',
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
            host.state.position = { row: TWO_STEPS, col: TWO_STEPS };
            virtualPlayer.state.movementLeft = ORIGIN;
            virtualPlayer.state.actionLeft = ORIGIN;

            const updated = service.tickTurnState(partyId);

            expect(updated?.turn.phase).toBe(TurnPhase.PreTurn);
            expect(updated?.turn.currentIndex).toBe(ONE_STEP);
            expect(updated?.players.find((player) => player.attributes.id === 'host')?.state.active).toBe(true);
            expect(updated?.players.find((player) => player.attributes.id === 'jv-1')?.state.active).toBe(false);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should move an aggressive virtual player one case around walls', () => {
        const partyId = 'party-a-virtual-maze-aggressive';
        const grid = [
            [ORIGIN, ORIGIN, ORIGIN],
            [THREE_STEPS, ORIGIN, ORIGIN],
            [ORIGIN, ORIGIN, ORIGIN],
        ];
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            service.createSession(
                partyId,
                'game-a-virtual-maze-aggressive',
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
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!host || !virtualPlayer) return;

            virtualPlayer.state.position = { row: ORIGIN, col: ORIGIN };
            host.state.position = { row: ORIGIN, col: TWO_STEPS };

            const updated = service.tickTurnState(partyId);

            const updatedVirtualPlayer = updated?.players.find((player) => player.attributes.id === 'jv-1');
            expect(updated?.turn.phase).toBe(TurnPhase.Turn);
            expect(updated?.combat).toBeUndefined();
            expect(updatedVirtualPlayer?.state.position).toBeDefined();
            if (!updatedVirtualPlayer?.state.position) return;

            expect(
                Math.abs(updatedVirtualPlayer.state.position.row - ORIGIN)
                + Math.abs(updatedVirtualPlayer.state.position.col - ORIGIN),
            ).toBe(ONE_STEP);
        } finally {
            randomSpy.mockRestore();
        }
    });
});
