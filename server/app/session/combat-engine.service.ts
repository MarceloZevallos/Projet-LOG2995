import { GridCoord } from '@common/game';
import {
    CombatPosture,
    CombatPostureState,
    CombatResult,
    CombatRollDetail,
    CombatRoundResult,
    PartyPlayer,
    PartySnapshot,
    PlayerId,
} from '@common/party';
import { getTileTypeAt, TILE_ICE_ID } from './game-session.utils';

const FALLBACK_COORDINATE = 0;
const MIN_DIE_ROLL = 1;

export const COMBAT_POSTURE_BONUS = 2;
export const ICE_COMBAT_PENALTY = -2;

type CombatStatKind = 'attack' | 'defense';
type DiceMode = 'random' | 'min' | 'max';
interface BuildRollDetailOptions {
    player: PartyPlayer;
    posture: CombatPosture;
    stat: CombatStatKind;
    initiatorId: PlayerId;
    debugMode: boolean;
    grid: number[][];
    random: () => number;
}

export interface ResolveCombatRoundOptions {
    round: number;
    p1: PartyPlayer;
    p2: PartyPlayer;
    posture: CombatPostureState;
    initiatorId: PlayerId;
    debugMode: boolean;
    grid: number[][];
    random?: () => number;
}

export const areCardinallyAdjacent = (source: GridCoord, target: GridCoord, isForSanctuary: boolean = false): boolean => {
    if (isForSanctuary) {
        let result = false;
        for (let dx = 0; dx <= 1; ++dx) {
            for (let dy = 0; dy <= 1; ++dy) {
                const newCoord = { row: target.row + dx, col: target.col + dy };
                result ||= areCardinallyAdjacent(source, newCoord);
            }
        }
        return result;
    }
    return getManhattanDistance(source, target) === 1;
};

export const findRespawnPosition = (
    snapshot: PartySnapshot,
    grid: number[][],
    targetId: string,
    isPassableTile: (grid: number[][], row: number, col: number) => boolean,
): GridCoord => {
    const target = snapshot.players.find((partyPlayer) => partyPlayer.attributes.id === targetId);
    if (!target) {
        return { row: FALLBACK_COORDINATE, col: FALLBACK_COORDINATE };
    }

    const occupied = new Set(
        snapshot.players
            .filter((player) => player.attributes.id !== targetId)
            .map((player) => coordKey(player.state.position)),
    );

    if (!occupied.has(coordKey(target.state.spawn)) && isPassableTile(grid, target.state.spawn.row, target.state.spawn.col)) {
        return { ...target.state.spawn };
    }

    const nearestFreeTile = findNearestFreeTile(target.state.spawn, grid, occupied, isPassableTile);
    if (nearestFreeTile) return nearestFreeTile;

    return { ...target.state.spawn };
};

export const resolveCombatRound = ({
    round,
    p1,
    p2,
    posture,
    initiatorId,
    debugMode,
    grid,
    random = Math.random,
}: ResolveCombatRoundOptions): CombatRoundResult => {
    const p1Attack = buildRollDetail({ player: p1, posture: posture.p1, stat: 'attack', initiatorId, debugMode, grid, random });
    const p1Defense = buildRollDetail({ player: p1, posture: posture.p1, stat: 'defense', initiatorId, debugMode, grid, random });
    const p2Attack = buildRollDetail({ player: p2, posture: posture.p2, stat: 'attack', initiatorId, debugMode, grid, random });
    const p2Defense = buildRollDetail({ player: p2, posture: posture.p2, stat: 'defense', initiatorId, debugMode, grid, random });

    const p1DamageDealt = Math.max(p1Attack.total - p2Defense.total, 0);
    const p2DamageDealt = Math.max(p2Attack.total - p1Defense.total, 0);

    return {
        round,
        p1: {
            playerId: p1.attributes.id,
            posture: posture.p1,
            attack: p1Attack,
            defense: p1Defense,
            attackDelta: p1Attack.total - p2Defense.total,
            damageDealt: p1DamageDealt,
            damageReceived: p2DamageDealt,
            remainingHealth: Math.max(0, p1.state.health - p2DamageDealt),
        },
        p2: {
            playerId: p2.attributes.id,
            posture: posture.p2,
            attack: p2Attack,
            defense: p2Defense,
            attackDelta: p2Attack.total - p1Defense.total,
            damageDealt: p2DamageDealt,
            damageReceived: p1DamageDealt,
            remainingHealth: Math.max(0, p2.state.health - p1DamageDealt),
        },
    };
};

export const applyCombatRound = (snapshot: PartySnapshot, round: CombatRoundResult): void => {
    const p1 = snapshot.players.find((player) => player.attributes.id === round.p1.playerId);
    const p2 = snapshot.players.find((player) => player.attributes.id === round.p2.playerId);
    if (p1) {
        p1.state.health = round.p1.remainingHealth;
        p1.state.totalHealthDealt = (p1.state.totalHealthDealt ?? 0) + round.p1.damageDealt;
        p1.state.totalHealthLost = (p1.state.totalHealthLost ?? 0) + round.p1.damageReceived;
    }
    if (p2) {
        p2.state.health = round.p2.remainingHealth;
        p2.state.totalHealthDealt = (p2.state.totalHealthDealt ?? 0) + round.p2.damageDealt;
        p2.state.totalHealthLost = (p2.state.totalHealthLost ?? 0) + round.p2.damageReceived;
    }
};

export const resolveCombatResult = (round: CombatRoundResult, endedByAbandon: boolean = false): CombatResult | undefined => {
    const p1Ko = isKnockedOut(round.p1.remainingHealth);
    const p2Ko = isKnockedOut(round.p2.remainingHealth);

    if (!p1Ko && !p2Ko) return undefined;
    if (p1Ko && p2Ko) {
        return {
            winnerId: null,
            loserId: null,
            endedByAbandon,
        };
    }

    if (p1Ko) {
        return {
            winnerId: round.p2.playerId,
            loserId: round.p1.playerId,
            endedByAbandon,
        };
    }

    return {
        winnerId: round.p1.playerId,
        loserId: round.p2.playerId,
        endedByAbandon,
    };
};

export const createAbandonCombatResult = (winnerId: PlayerId, loserId: PlayerId): CombatResult => {
    return {
        winnerId,
        loserId,
        endedByAbandon: true,
    };
};

export const getKnockedOutPlayerIds = (round: CombatRoundResult): PlayerId[] => {
    return [round.p1, round.p2]
        .filter((player) => isKnockedOut(player.remainingHealth))
        .map((player) => player.playerId);
};

export const applyKnockoutConsequences = (
    snapshot: PartySnapshot,
    grid: number[][],
    knockedOutPlayerIds: PlayerId[],
    isPassableTile: (grid: number[][], row: number, col: number) => boolean,
): void => {
    for (const playerId of knockedOutPlayerIds) {
        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player) continue;

        player.state.position = findRespawnPosition(snapshot, grid, playerId, isPassableTile);
        player.state.health = player.attributes.stats.maxHealth;
    }
};

export const applyCombatVictory = (snapshot: PartySnapshot, result: CombatResult | undefined): void => {
    if (!result) return;

    const winner = snapshot.players.find((player) => player.attributes.id === result.winnerId);
    const loser = snapshot.players.find((player) => player.attributes.id === result.loserId);
    if (winner) {
        winner.state.victories++;
    }
    if (loser) {
        loser.state.defeats = (loser.state.defeats ?? 0) + 1;
    }
};

export const getCombatPostureBonus = (posture: CombatPosture, stat: CombatStatKind): number => {
    if (stat === 'attack') {
        return posture === CombatPosture.Offensive ? COMBAT_POSTURE_BONUS : 0;
    }

    return posture === CombatPosture.Defensive ? COMBAT_POSTURE_BONUS : 0;
};

export const getCombatPenalty = (player: PartyPlayer, grid: number[][]): number => {
    return isPlayerOnIce(player, grid) ? ICE_COMBAT_PENALTY : 0;
};

export const isPlayerOnIce = (player: PartyPlayer, grid: number[][]): boolean => {
    return getTileTypeAt(grid, player.state.position.row, player.state.position.col) === TILE_ICE_ID;
};

export const parseDiceSides = (dice: string): number => {
    const match = /d(\d+)/i.exec(dice.trim());
    if (!match) return MIN_DIE_ROLL;

    const sides = Number(match[1]);
    return Number.isFinite(sides) && sides > 0 ? sides : MIN_DIE_ROLL;
};

export const rollCombatDie = (dice: string, mode: DiceMode = 'random', random: () => number = Math.random): number => {
    const sides = parseDiceSides(dice);
    if (mode === 'max') return sides;
    if (mode === 'min') return MIN_DIE_ROLL;

    return Math.floor(random() * sides) + MIN_DIE_ROLL;
};

const findNearestFreeTile = (
    origin: GridCoord,
    grid: number[][],
    occupied: Set<string>,
    isPassableTile: (grid: number[][], row: number, col: number) => boolean,
): GridCoord | undefined => {
    const rowCount = grid.length;
    if (rowCount === 0) return undefined;
    const colCount = grid[0]?.length ?? 0;
    if (colCount === 0) return undefined;

    const candidates: GridCoord[] = [];
    for (let row = 0; row < rowCount; row++) {
        for (let col = 0; col < colCount; col++) {
            candidates.push({ row, col });
        }
    }

    candidates.sort((left, right) => {
        const distanceDiff = getManhattanDistance(origin, left) - getManhattanDistance(origin, right);
        if (distanceDiff !== 0) return distanceDiff;
        const rowDiff = left.row - right.row;
        if (rowDiff !== 0) return rowDiff;
        return left.col - right.col;
    });

    return candidates.find((candidate) => {
        if (occupied.has(coordKey(candidate))) return false;
        return isPassableTile(grid, candidate.row, candidate.col);
    });
};

const buildRollDetail = ({
    player,
    posture,
    stat,
    initiatorId,
    debugMode,
    grid,
    random,
}: BuildRollDetailOptions): CombatRollDetail => {
    const base = stat === 'attack' ? player.attributes.stats.attack : player.attributes.stats.defense;
    const postureBonus = getCombatPostureBonus(posture, stat);
    const dice = rollCombatDie(
        stat === 'attack' ? player.attributes.dice.attack : player.attributes.dice.defense,
        getDiceMode(player.attributes.id, initiatorId, debugMode),
        random,
    );
    const penalty = getCombatPenalty(player, grid);

    return {
        base,
        postureBonus,
        dice,
        penalty,
        total: base + postureBonus + dice + penalty,
    };
};

const getDiceMode = (playerId: PlayerId, initiatorId: PlayerId, debugMode: boolean): DiceMode => {
    if (!debugMode) return 'random';
    return playerId === initiatorId ? 'max' : 'min';
};

const getManhattanDistance = (source: GridCoord, target: GridCoord): number => {
    return Math.abs(source.row - target.row) + Math.abs(source.col - target.col);
};

const coordKey = (coord: GridCoord): string => {
    return `${coord.row}:${coord.col}`;
};

const isKnockedOut = (remainingHealth: number): boolean => {
    return remainingHealth <= 0;
};
