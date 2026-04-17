import { EndGamePlayerSummary, GameMode, PartyPlayer, PartySnapshot, SessionState, TeamName, TurnPhase } from '@common/party';
import { buildEndGamePlayerSummaries, buildEndGameStatistics, buildRealtimeStateSignature, getEndGameReason } from './game.gateway.helpers';

const GAME_DURATION_SECONDS = 75;
const TOTAL_TURNS = 9;
const TILES_VISITED_PERCENTAGE = 40;
const DOORS_MANIPULATED_PERCENTAGE = 50;
const SANCTUARIES_USED_PERCENTAGE = 25;
const FLAG_HOLDERS_COUNT = 3;

describe('game.gateway.helpers', () => {
    it('buildRealtimeStateSignature should return "missing" when no snapshot is provided', () => {
        expect(buildRealtimeStateSignature(undefined)).toBe('missing');
    });

    it('buildRealtimeStateSignature should include normalized realtime data', () => {
        const snapshot = createSnapshot(
            [createPlayer('host', 'Host')],
            { mode: GameMode.Classic },
        );

        const signature = buildRealtimeStateSignature(snapshot);
        const parsed = JSON.parse(signature) as {
            combat: null;
            debugMode: boolean;
            players: { id: string }[];
            turn: { currentIndex: number; phase: string };
        };

        expect(parsed.combat).toBeNull();
        expect(parsed.debugMode).toBe(false);
        expect(parsed.turn.phase).toBe(TurnPhase.Turn);
        expect(parsed.players.length).toBe(1);
        expect(parsed.players[0].id).toBe('host');
    });

    it('buildEndGamePlayerSummaries should sort by victories, then dealt damage, then name', () => {
        const snapshot = createSnapshot([
            createPlayer('p2', 'Bob', { totalHealthDealt: 10, victories: 1 }),
            createPlayer('p1', 'Alice', { totalHealthDealt: 1, victories: 2 }),
            createPlayer('p3', 'Charlie', { totalHealthDealt: 10, victories: 1 }),
        ]);

        const summaries = buildEndGamePlayerSummaries(snapshot);

        expect(summaries.map((summary) => summary.name)).toEqual(['Alice', 'Bob', 'Charlie']);
    });

    it('buildEndGamePlayerSummaries should default optional combat metrics to 0', () => {
        const snapshot = createSnapshot([createPlayer('p1', 'Alice')]);

        const [summary] = buildEndGamePlayerSummaries(snapshot);
        const expectedSummary: EndGamePlayerSummary = {
            avatar: 'alice.png',
            defeats: 0,
            id: 'p1',
            name: 'Alice',
            totalHealthDealt: 0,
            totalHealthLost: 0,
            victories: 0,
            visitedTilesPercentage: 0,
        };

        expect(summary).toEqual(expectedSummary);
    });

    it('buildEndGameStatistics should apply provided global overrides and applicability flags', () => {
        const snapshot = createSnapshot([createPlayer('p1', 'Alice', { victories: 1 })], { mode: GameMode.Ctf });

        const statistics = buildEndGameStatistics(snapshot, GAME_DURATION_SECONDS, TOTAL_TURNS, {
            doorsApplicable: true,
            doorsManipulatedPercentage: DOORS_MANIPULATED_PERCENTAGE,
            flagHoldersApplicable: true,
            flagHoldersCount: FLAG_HOLDERS_COUNT,
            sanctuariesApplicable: true,
            sanctuariesUsedPercentage: SANCTUARIES_USED_PERCENTAGE,
            tilesVisitedPercentage: TILES_VISITED_PERCENTAGE,
        });

        expect(statistics.global.gameDurationSeconds).toBe(GAME_DURATION_SECONDS);
        expect(statistics.global.totalTurns).toBe(TOTAL_TURNS);
        expect(statistics.global.tilesVisitedPercentage).toBe(TILES_VISITED_PERCENTAGE);
        expect(statistics.global.doorsManipulatedPercentage).toBe(DOORS_MANIPULATED_PERCENTAGE);
        expect(statistics.global.sanctuariesUsedPercentage).toBe(SANCTUARIES_USED_PERCENTAGE);
        expect(statistics.global.flagHoldersCount).toBe(FLAG_HOLDERS_COUNT);
        expect(statistics.global.doorsApplicable).toBe(true);
        expect(statistics.global.sanctuariesApplicable).toBe(true);
        expect(statistics.global.flagHoldersApplicable).toBe(true);
    });

    it('getEndGameReason should prioritize organizer abandonment', () => {
        const organizer = createPlayer('org', 'Organizer', { abandoned: true, isOrganizer: true });
        const snapshot = createSnapshot([organizer]);

        expect(getEndGameReason(snapshot, undefined)).toContain("l'organisateur");
    });

    it('getEndGameReason should describe CTF cancellation when ended without winner', () => {
        const snapshot = createSnapshot(
            [createPlayer('p1', 'Alice')],
            { endedWithoutWinner: true, mode: GameMode.Ctf },
        );

        expect(getEndGameReason(snapshot, undefined)).toContain("equipe n'a plus de joueurs actifs");
    });

    it('getEndGameReason should include winner team details in CTF mode', () => {
        const winner = createPlayer('p1', 'Alice', { team: TeamName.TheTitans, victories: 3 });
        const snapshot = createSnapshot([winner], { mode: GameMode.Ctf });

        expect(getEndGameReason(snapshot, winner)).toContain(TeamName.TheTitans);
        expect(getEndGameReason(snapshot, winner)).toContain('Alice');
    });

    it('getEndGameReason should mention winner victories in classic mode', () => {
        const winner = createPlayer('p1', 'Alice', { victories: 2 });
        const snapshot = createSnapshot([winner], { mode: GameMode.Classic });

        expect(getEndGameReason(snapshot, winner)).toContain('Alice');
        expect(getEndGameReason(snapshot, winner)).toContain('2 victoires');
    });
});

function createSnapshot(
    players: PartyPlayer[],
    overrides?: Partial<PartySnapshot>,
): PartySnapshot {
    return {
        sanctuaries: [],
        combat: undefined,
        debugMode: false,
        endedWithoutWinner: false,
        flag: undefined,
        gameId: 'game-1',
        id: 'party-1',
        mode: GameMode.Classic,
        players,
        state: SessionState.Started,
        turn: {
            currentIndex: 0,
            order: players.map((player) => player.attributes.id),
            phase: TurnPhase.Turn,
            preTurnRemainingSeconds: 3,
            turnRemainingSeconds: 30,
        },
        visibleSpawns: [],
        ...overrides,
    };
}

function createPlayer(
    id: string,
    name: string,
    overrides?: {
        abandoned?: boolean;
        isOrganizer?: boolean;
        team?: TeamName | null;
        totalHealthDealt?: number;
        victories?: number;
    },
): PartyPlayer {
    return {
        attributes: {
            avatar: `${name.toLowerCase()}.png`,
            dice: { attack: 'd6', defense: 'd4' },
            id,
            initialSpawn: { row: 0, col: 0 },
            isOrganizer: overrides?.isOrganizer ?? false,
            name,
            stats: { attack: 4, defense: 4, maxHealth: 6, speed: 4 },
        },
        state: {
            abandoned: overrides?.abandoned ?? false,
            actionLeft: 1,
            active: true,
            carriedFlag: undefined,
            health: 6,
            movementLeft: 4,
            position: { row: 0, col: 0 },
            spawn: { row: 0, col: 0 },
            team: overrides?.team ?? null,
            totalHealthDealt: overrides?.totalHealthDealt,
            victories: overrides?.victories ?? 0,
            buff: {
                attack: {},
                health: {},
            },
        },
    };
}
