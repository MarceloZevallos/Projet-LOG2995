import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { CombatPosture, SessionState, TurnPhase } from '@common/party';
import {
    advanceToTurnPhase,
    baseSpawns,
    COMBAT_TIMER_RESET,
    makePlayer,
    NEXT_COMBAT_TURN,
    ONE_STEP,
    ORIGIN,
    SAFE_COMBAT_HEALTH,
    SPEED_4,
    SPEED_8,
    TWO_STEPS,
} from './game-session.service.spec.helpers';

describe('GameSessionService combat setup and posture handling', () => {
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

    it('executeAttack should reject a non-adjacent target without consuming the action', () => {
        const partyId = 'party-g';
        service.createSession(partyId, 'game-g', makePlayer('host', SPEED_8), baseSpawns);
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
        target.state.position = { row: TWO_STEPS, col: TWO_STEPS };

        expect(service.executeAttack(partyId, host.attributes.id, target.attributes.id)).toBeUndefined();

        target.state.position = { row: ORIGIN, col: ONE_STEP };
        const resolved = service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        expect(resolved).toBeDefined();
        expect(resolved?.turn.phase).toBe(TurnPhase.Combat);
        expect(resolved?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(ORIGIN);
        expect(resolved?.players.find((player) => player.attributes.id === host.attributes.id)?.state.actionLeft).toBe(ORIGIN);
    });

    it('executeAttack should initialize combat state for adjacent players', () => {
        const partyId = 'party-h';
        service.createSession(partyId, 'game-h', makePlayer('host', SPEED_8), baseSpawns);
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

        const updated = service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        expect(updated).toBeDefined();
        expect(updated?.turn.phase).toBe(TurnPhase.Combat);
        expect(updated?.combat).toEqual({
            p1Id: host.attributes.id,
            p2Id: target.attributes.id,
            initiatorId: host.attributes.id,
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
        });
    });

    it('chooseCombatPosture should record the selected posture for a combat participant', () => {
        const partyId = 'party-h-posture';
        service.createSession(partyId, 'game-h-posture', makePlayer('host', SPEED_8), baseSpawns);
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
        const updated = service.chooseCombatPosture(partyId, host.attributes.id, CombatPosture.Offensive);

        expect(updated?.combat?.posture.p1).toBe(CombatPosture.Offensive);
        expect(updated?.combat?.choices.p1Submitted).toBe(true);
        expect(updated?.combat?.posture.p2).toBe(CombatPosture.None);
        expect(updated?.combat?.choices.p2Submitted).toBe(false);
    });

    it('chooseCombatPosture should resolve the round immediately when both players have submitted', () => {
        const partyId = 'party-h-double-posture';
        service.createSession(partyId, 'game-h-double-posture', makePlayer('host', SPEED_8), baseSpawns);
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
        const updated = service.chooseCombatPosture(partyId, target.attributes.id, CombatPosture.Defensive);

        expect(updated?.combat?.lastRound).toBeDefined();
        expect(updated?.combat?.combatTurn).toBe(NEXT_COMBAT_TURN);
        expect(updated?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);
        expect(updated?.combat?.choices.p1Submitted).toBe(false);
        expect(updated?.combat?.choices.p2Submitted).toBe(false);
    });

    it('executeAttack should allow only one combat action per turn', () => {
        const partyId = 'party-i';
        service.createSession(partyId, 'game-i', makePlayer('host', SPEED_8), baseSpawns);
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

        const first = service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        expect(first).toBeDefined();
        expect(first?.turn.phase).toBe(TurnPhase.Combat);
        expect(first?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(ORIGIN);

        target.state.position = { row: ORIGIN, col: ONE_STEP };
        expect(service.executeAttack(partyId, host.attributes.id, target.attributes.id)).toBeUndefined();
        const after = service.getSnapshot(partyId);
        expect(after?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(ORIGIN);
    });

    it('executeAttack should not finish the game when combat starts', () => {
        const partyId = 'party-j';
        service.createSession(partyId, 'game-j', makePlayer('host', SPEED_8), baseSpawns);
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

        host.state.victories = 2;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        target.state.position = { row: ORIGIN, col: ONE_STEP };

        const ended = service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        expect(ended).toBeDefined();
        expect(ended?.state).toBe(SessionState.Started);
        expect(ended?.turn.phase).toBe(TurnPhase.Combat);
        expect(ended?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(2);
        expect(service.getWinner(partyId)).toBeUndefined();
    });

    it('executeAttack should still work after movement even when availability cache was previously canAct=false', () => {
        const partyId = 'party-k';
        service.createSession(partyId, 'game-k', makePlayer('host', SPEED_8), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(host).toBeDefined();
        expect(target).toBeDefined();
        if (!host || !target || !snapshot) return;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        target.state.position = { row: ORIGIN, col: ONE_STEP };
        snapshot.turn.order = ['host', 'p2'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;

        service.setInteractionAvailability(partyId, host.attributes.id, true, false);

        const updated = service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        expect(updated).toBeDefined();
        expect(updated?.turn.phase).toBe(TurnPhase.Combat);
    });
});
