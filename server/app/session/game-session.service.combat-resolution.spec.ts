import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { CombatPosture, SessionState, TurnPhase } from '@common/party';
import {
    advanceToTurnPhase,
    baseSpawns,
    COMBAT_TIMER_AFTER_ONE_TICK,
    COMBAT_TIMER_RESET,
    makePlayer,
    NEXT_COMBAT_TURN,
    ONE_EXCHANGE_COMBAT_ANIMATION_FREEZE_SECONDS,
    ONE_STEP,
    ORIGIN,
    REQUIRED_VICTORIES,
    SAFE_COMBAT_HEALTH,
    setupResolvedCombatRoundScenario,
    SPEED_4,
    SPEED_8,
    STANDARD_COMBAT_ANIMATION_FREEZE_SECONDS,
} from './game-session.service.spec.helpers';

describe('GameSessionService combat resolution', () => {
    let service: GameSessionService;
    let sanctuaryService: SanctuaryService;

    beforeEach(() => {
        sanctuaryService = new SanctuaryService();
        service = new GameSessionService(sanctuaryService);
    });

    it('tickTurnState should freeze the combat timer long enough for a single combat exchange animation', () => {
        const partyId = 'party-h-combat-freeze';
        service.createSession(partyId, 'game-h-combat-freeze', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(host).toBeDefined();
        expect(target).toBeDefined();
        if (!host || !target) return;

        host.attributes.stats.maxHealth = SAFE_COMBAT_HEALTH;
        host.state.health = SAFE_COMBAT_HEALTH;
        target.attributes.stats.maxHealth = SAFE_COMBAT_HEALTH;
        target.state.health = SAFE_COMBAT_HEALTH;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        target.state.position = { row: ORIGIN, col: ONE_STEP };

        service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        service.chooseCombatPosture(partyId, host.attributes.id, CombatPosture.Offensive);
        service.chooseCombatPosture(partyId, target.attributes.id, CombatPosture.Defensive);

        for (let tick = 0; tick < ONE_EXCHANGE_COMBAT_ANIMATION_FREEZE_SECONDS; tick++) {
            const updated = service.tickTurnState(partyId);
            expect(updated?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);
        }

        const afterFreeze = service.tickTurnState(partyId);
        expect(afterFreeze?.combat?.remainingSeconds).toBe(COMBAT_TIMER_AFTER_ONE_TICK);
    });

    it('tickTurnState should keep the combat timer frozen during a standard two-step combat animation', () => {
        const partyId = 'party-h-combat-standard-freeze';
        setupResolvedCombatRoundScenario(service, partyId);

        const resolved = service.tickTurnState(partyId);
        expect(resolved?.combat?.lastRound).toBeDefined();
        expect(resolved?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);

        for (let tick = 0; tick < STANDARD_COMBAT_ANIMATION_FREEZE_SECONDS; tick++) {
            const updated = service.tickTurnState(partyId);
            expect(updated?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);
        }

        const afterFreeze = service.tickTurnState(partyId);
        expect(afterFreeze?.combat?.remainingSeconds).toBe(COMBAT_TIMER_AFTER_ONE_TICK);
    });

    it('tickTurnState should keep the combat timer frozen until both combat participants confirm animation completion', () => {
        const partyId = 'party-h-combat-client-freeze';
        const { host, target } = setupResolvedCombatRoundScenario(service, partyId);

        const resolved = service.tickTurnState(partyId);
        expect(resolved?.combat?.lastRound?.round).toBe(ONE_STEP);
        expect(resolved?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);

        service.completeCombatRoundAnimation(partyId, host.attributes.id, ONE_STEP);
        const stillFrozen = service.tickTurnState(partyId);
        expect(stillFrozen?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);

        service.completeCombatRoundAnimation(partyId, target.attributes.id, ONE_STEP);
        const resumed = service.tickTurnState(partyId);
        expect(resumed?.combat?.remainingSeconds).toBe(COMBAT_TIMER_AFTER_ONE_TICK);
    });

    it('tickTurnState should decrease the combat timer during combat', () => {
        const partyId = 'party-h-combat-timer';
        service.createSession(partyId, 'game-h-combat-timer', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(host).toBeDefined();
        expect(target).toBeDefined();
        if (!host || !target) return;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        target.state.position = { row: ORIGIN, col: ONE_STEP };
        service.executeAttack(partyId, host.attributes.id, target.attributes.id);

        const updated = service.tickTurnState(partyId);
        expect(updated?.combat?.remainingSeconds).toBe(COMBAT_TIMER_AFTER_ONE_TICK);
        expect(updated?.turn.phase).toBe(TurnPhase.Combat);
    });

    it('tickTurnState should resolve the round when the combat timer expires', () => {
        const partyId = 'party-h-combat-timeout';
        service.createSession(partyId, 'game-h-combat-timeout', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(host).toBeDefined();
        expect(target).toBeDefined();
        if (!host || !target) return;

        host.attributes.stats.maxHealth = SAFE_COMBAT_HEALTH;
        host.state.health = SAFE_COMBAT_HEALTH;
        target.attributes.stats.maxHealth = SAFE_COMBAT_HEALTH;
        target.state.health = SAFE_COMBAT_HEALTH;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        target.state.position = { row: ORIGIN, col: ONE_STEP };

        service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        const combat = service.getSnapshot(partyId)?.combat;
        if (!combat) return;
        combat.remainingSeconds = ONE_STEP;

        const updated = service.tickTurnState(partyId);
        expect(updated?.combat?.lastRound).toBeDefined();
        expect(updated?.combat?.combatTurn).toBe(NEXT_COMBAT_TURN);
        expect(updated?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);
    });

    it('leaveSession should award the combat victory to the remaining participant on abandon', () => {
        const partyId = 'party-h-combat-abandon';
        service.createSession(partyId, 'game-h-combat-abandon', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(host).toBeDefined();
        expect(target).toBeDefined();
        if (!host || !target) return;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        target.state.position = { row: ORIGIN, col: ONE_STEP };

        service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        const updated = service.leaveSession(partyId, target.attributes.id);

        expect(updated?.combat).toBeUndefined();
        expect(updated?.combatFeedback?.result).toEqual({
            endedByAbandon: true,
            loserId: target.attributes.id,
            winnerId: host.attributes.id,
        });
        expect(updated?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(1);
        expect(updated?.players.find((player) => player.attributes.id === target.attributes.id)?.state.abandoned).toBe(true);
        expect(updated?.state).toBe(SessionState.Finished);
        expect(updated?.endedWithoutWinner).toBe(true);
    });

    it('resolveCombatRound should automatically pass the turn to the next player after combat ends', () => {
        const partyId = 'party-h-combat-auto-end-turn';
        service.createSession(partyId, 'game-h-combat-auto-end-turn', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(host).toBeDefined();
        expect(target).toBeDefined();
        if (!snapshot || !host || !target) return;

        snapshot.debugMode = true;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        target.state.position = { row: ORIGIN, col: ONE_STEP };
        target.state.health = ONE_STEP;
        snapshot.turn.order = ['host', 'p2'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;
        host.state.active = true;
        target.state.active = false;

        service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        const combat = service.getSnapshot(partyId)?.combat;
        if (!combat) return;
        combat.remainingSeconds = ONE_STEP;

        const updated = service.tickTurnState(partyId);

        expect(updated?.combat).toBeUndefined();
        expect(updated?.turn.phase).toBe(TurnPhase.PreTurn);
        expect(updated?.turn.currentIndex).toBe(ONE_STEP);
        expect(updated?.players.find((player) => player.attributes.id === 'p2')?.state.active).toBe(true);
        expect(updated?.players.find((player) => player.attributes.id === 'host')?.state.active).toBe(false);
    });

    it('resolveCombatRound should finish the session when a player reaches three victories', () => {
        const partyId = 'party-h-combat-victory-threshold';
        service.createSession(partyId, 'game-h-combat-victory-threshold', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(host).toBeDefined();
        expect(target).toBeDefined();
        if (!host || !target) return;

        snapshot.debugMode = true;
        host.state.victories = 2;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        target.state.position = { row: ORIGIN, col: ONE_STEP };
        target.state.health = ONE_STEP;

        service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        const combat = service.getSnapshot(partyId)?.combat;
        if (!combat) return;
        combat.remainingSeconds = ONE_STEP;

        const updated = service.tickTurnState(partyId);

        expect(updated?.state).toBe(SessionState.Finished);
        expect(updated?.turn.phase).toBe(TurnPhase.Ended);
        expect(updated?.endedWithoutWinner).not.toBe(true);
        expect(updated?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(REQUIRED_VICTORIES);
        expect(service.getWinner(partyId)?.attributes.id).toBe(host.attributes.id);
    });
});
