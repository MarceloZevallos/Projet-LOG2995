import { CombatPosture, GameMode, PartyPlayer, PartySnapshot, SessionState, TurnPhase } from '@common/party';
import {
    COMBAT_POSTURE_BONUS,
    ICE_COMBAT_PENALTY,
    applyCombatRound,
    applyCombatVictory,
    applyKnockoutConsequences,
    areCardinallyAdjacent,
    createAbandonCombatResult,
    findRespawnPosition,
    getCombatPenalty,
    getKnockedOutPlayerIds,
    isPlayerOnIce,
    parseDiceSides,
    resolveCombatResult,
    resolveCombatRound,
    rollCombatDie,
} from './combat-engine.service';

const MAX_HEALTH = 10;
const ORIGIN = 0;
const BASE_STAT = 4;
const PLAYER_SPEED = 4;
const THREE_DAMAGE = 3;
const D4_SIDES = 4;
const HALF_RANDOM_ROLL = 0.5;
const D6_SIDES = 6;
const SEVEN_HEALTH = 7;

const buildPlayer = ({
    id,
    attack = BASE_STAT,
    defense = BASE_STAT,
    health = MAX_HEALTH,
    position = { row: ORIGIN, col: ORIGIN },
    spawn = position,
    attackDice = 'd6',
    defenseDice = 'd4',
}: {
    id: string;
    attack?: number;
    defense?: number;
    health?: number;
    position?: { row: number; col: number };
    spawn?: { row: number; col: number };
    attackDice?: string;
    defenseDice?: string;
}): PartyPlayer => ({
    attributes: {
        id,
        name: id,
        avatar: `${id}.png`,
        stats: {
            maxHealth: MAX_HEALTH,
            speed: PLAYER_SPEED,
            attack,
            defense,
        },
        dice: {
            attack: attackDice,
            defense: defenseDice,
        },
        initialSpawn: { ...spawn },
    },
    state: {
        position: { ...position },
        health,
        movementLeft: PLAYER_SPEED,
        actionLeft: 1,
        victories: 0,
        team: null,
        active: false,
        carriedFlag: undefined,
        spawn: { ...spawn },
        abandoned: false,
        buff: {
            attack: {},
            health: {},
        },
    },
});

const buildSnapshot = (players: PartyPlayer[]): PartySnapshot => ({
    id: 'party-test',
    state: SessionState.Started,
    gameId: 'game-test',
    mode: GameMode.Classic,
    turn: {
        order: players.map((player) => player.attributes.id),
        currentIndex: 0,
        phase: TurnPhase.Combat,
        preTurnRemainingSeconds: 0,
        turnRemainingSeconds: 0,
    },
    players,
    visibleSpawns: [],
    debugMode: false,
    flag: undefined,
    sanctuaries: [],
});

describe('combat-engine.service', () => {
    it('areCardinallyAdjacent should only accept orthogonal neighbours', () => {
        expect(areCardinallyAdjacent({ row: 0, col: 0 }, { row: 0, col: 1 })).toBe(true);
        expect(areCardinallyAdjacent({ row: 0, col: 0 }, { row: 1, col: 0 })).toBe(true);
        expect(areCardinallyAdjacent({ row: 0, col: 0 }, { row: 1, col: 1 })).toBe(false);
        expect(areCardinallyAdjacent({ row: 0, col: 0 }, { row: 0, col: 2 })).toBe(false);
    });

    it('parseDiceSides and rollCombatDie should support min, max and random rolls', () => {
        expect(parseDiceSides('d4')).toBe(D4_SIDES);
        expect(parseDiceSides('D6')).toBe(D6_SIDES);
        expect(rollCombatDie('d6', 'min')).toBe(1);
        expect(rollCombatDie('d6', 'max')).toBe(D6_SIDES);
        expect(rollCombatDie('d6', 'random', () => HALF_RANDOM_ROLL)).toBe(D4_SIDES);
    });

    it('resolveCombatRound should apply posture bonuses', () => {
        const p1 = buildPlayer({ id: 'p1', attack: 6, defense: 4, attackDice: 'd4', defenseDice: 'd4' });
        const p2 = buildPlayer({ id: 'p2', attack: 4, defense: 3, attackDice: 'd4', defenseDice: 'd4', position: { row: 0, col: 1 } });

        const round = resolveCombatRound({
            round: 1,
            p1,
            p2,
            posture: {
                p1: CombatPosture.Offensive,
                p2: CombatPosture.Defensive,
            },
            initiatorId: 'p1',
            debugMode: false,
            grid: [[0, 0], [0, 0]],
            random: () => 0,
        });

        expect(round.p1.attack.postureBonus).toBe(COMBAT_POSTURE_BONUS);
        expect(round.p2.defense.postureBonus).toBe(COMBAT_POSTURE_BONUS);
        expect(round.p1.damageDealt).toBe(THREE_DAMAGE);
        expect(round.p2.damageDealt).toBe(0);
        expect(round.p2.remainingHealth).toBe(SEVEN_HEALTH);
    });

    it('resolveCombatRound should apply ice penalties to both attack and defense', () => {
        const p1 = buildPlayer({ id: 'p1', attack: 6, defense: 4, position: { row: 0, col: 0 } });
        const p2 = buildPlayer({ id: 'p2', attack: 4, defense: 4, position: { row: 0, col: 1 } });
        const grid = [
            [2, 0],
            [0, 0],
        ];

        const round = resolveCombatRound({
            round: 1,
            p1,
            p2,
            posture: {
                p1: CombatPosture.None,
                p2: CombatPosture.None,
            },
            initiatorId: 'p1',
            debugMode: false,
            grid,
            random: () => 0,
        });

        expect(isPlayerOnIce(p1, grid)).toBe(true);
        expect(getCombatPenalty(p1, grid)).toBe(ICE_COMBAT_PENALTY);
        expect(round.p1.attack.penalty).toBe(ICE_COMBAT_PENALTY);
        expect(round.p1.defense.penalty).toBe(ICE_COMBAT_PENALTY);
        expect(round.p2.attack.penalty).toBe(0);
        expect(round.p2.damageDealt).toBe(2);
    });

    it('resolveCombatRound should force initiator max dice and opponent min dice in debug mode', () => {
        const p1 = buildPlayer({ id: 'p1', attackDice: 'd6', defenseDice: 'd4' });
        const p2 = buildPlayer({ id: 'p2', attackDice: 'd6', defenseDice: 'd4', position: { row: 0, col: 1 } });

        const round = resolveCombatRound({
            round: 1,
            p1,
            p2,
            posture: {
                p1: CombatPosture.None,
                p2: CombatPosture.None,
            },
            initiatorId: 'p1',
            debugMode: true,
            grid: [[0, 0], [0, 0]],
        });

        expect(round.p1.attack.dice).toBe(D6_SIDES);
        expect(round.p1.defense.dice).toBe(D4_SIDES);
        expect(round.p2.attack.dice).toBe(1);
        expect(round.p2.defense.dice).toBe(1);
    });

    it('resolveCombatResult should detect a winner and apply damage to snapshot players', () => {
        const p1 = buildPlayer({ id: 'p1', attack: 8, defense: 2, health: 6 });
        const p2 = buildPlayer({ id: 'p2', attack: 2, defense: 1, health: THREE_DAMAGE, position: { row: 0, col: 1 } });
        const snapshot = buildSnapshot([p1, p2]);

        const round = resolveCombatRound({
            round: 1,
            p1,
            p2,
            posture: {
                p1: CombatPosture.Offensive,
                p2: CombatPosture.None,
            },
            initiatorId: 'p1',
            debugMode: true,
            grid: [[0, 0], [0, 0]],
        });

        applyCombatRound(snapshot, round);
        const result = resolveCombatResult(round);

        expect(snapshot.players[0].state.health).toBe(round.p1.remainingHealth);
        expect(snapshot.players[1].state.health).toBe(0);
        expect(snapshot.players[0].state.totalHealthDealt).toBe(round.p1.damageDealt);
        expect(snapshot.players[0].state.totalHealthLost).toBe(round.p1.damageReceived);
        expect(snapshot.players[1].state.totalHealthDealt).toBe(round.p2.damageDealt);
        expect(snapshot.players[1].state.totalHealthLost).toBe(round.p2.damageReceived);
        expect(result).toEqual({
            winnerId: 'p1',
            loserId: 'p2',
            endedByAbandon: false,
        });
        expect(getKnockedOutPlayerIds(round)).toEqual(['p2']);
    });

    it('resolveCombatResult should return a tie on double knockout', () => {
        const p1 = buildPlayer({ id: 'p1', attack: 8, defense: 1, health: THREE_DAMAGE });
        const p2 = buildPlayer({ id: 'p2', attack: 8, defense: 1, health: THREE_DAMAGE, position: { row: 0, col: 1 } });

        const round = resolveCombatRound({
            round: 1,
            p1,
            p2,
            posture: {
                p1: CombatPosture.Offensive,
                p2: CombatPosture.Offensive,
            },
            initiatorId: 'p1',
            debugMode: true,
            grid: [[0, 0], [0, 0]],
        });

        expect(resolveCombatResult(round)).toEqual({
            winnerId: null,
            loserId: null,
            endedByAbandon: false,
        });
        expect(getKnockedOutPlayerIds(round)).toEqual(['p1', 'p2']);
    });

    it('applyKnockoutConsequences should respawn defeated players and restore health', () => {
        const p1 = buildPlayer({ id: 'p1', position: { row: 0, col: 0 }, spawn: { row: 0, col: 0 } });
        const p2 = buildPlayer({
            id: 'p2',
            health: 0,
            position: { row: 0, col: 1 },
            spawn: { row: 0, col: 0 },
        });
        const snapshot = buildSnapshot([p1, p2]);
        const grid = [
            [0, 0],
            [0, 0],
        ];

        applyKnockoutConsequences(
            snapshot,
            grid,
            ['p2'],
            (currentGrid, row, col) => currentGrid[col]?.[row] === 0,
        );

        expect(snapshot.players[1].state.health).toBe(MAX_HEALTH);
        expect(snapshot.players[1].state.position).toEqual({ row: 0, col: 1 });
    });

    it('findRespawnPosition should prefer spawn and then nearest free tile', () => {
        const p1 = buildPlayer({ id: 'p1', position: { row: 0, col: 0 }, spawn: { row: 0, col: 0 } });
        const p2 = buildPlayer({ id: 'p2', position: { row: 0, col: 1 }, spawn: { row: 0, col: 1 } });
        const snapshot = buildSnapshot([p1, p2]);
        const grid = [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ];

        expect(findRespawnPosition(snapshot, grid, 'p2', () => true)).toEqual({ row: 0, col: 1 });

        snapshot.players[0].state.position = { row: 0, col: 1 };
        expect(findRespawnPosition(snapshot, grid, 'p2', () => true)).toEqual({ row: 0, col: 0 });
    });

    it('applyCombatVictory and createAbandonCombatResult should support combat completion helpers', () => {
        const p1 = buildPlayer({ id: 'p1' });
        const p2 = buildPlayer({ id: 'p2', position: { row: 0, col: 1 } });
        const snapshot = buildSnapshot([p1, p2]);
        const result = createAbandonCombatResult('p1', 'p2');

        applyCombatVictory(snapshot, result);

        expect(snapshot.players[0].state.victories).toBe(1);
        expect(snapshot.players[1].state.defeats).toBe(1);
        expect(result.endedByAbandon).toBe(true);
    });
});
