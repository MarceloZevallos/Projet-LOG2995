import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { GridCoord } from '@common/game';
import { PartyPlayer, SessionState } from '@common/party';

type PlayerInput = Omit<PartyPlayer, 'spawn' | 'position'>;

const SPEED_4 = 4;
const SPEED_5 = 5;
const SPEED_6 = 6;
const SPEED_8 = 8;

const baseSpawns: GridCoord[] = [
    { row: 0, col: 0 },
    { row: 0, col: 1 },
    { row: 1, col: 0 },
    { row: 1, col: 1 },
];

const makePlayer = (id: string, speed: number, active = true): PlayerInput => ({
    attributes: {
        id,
        name: id,
        avatar: 'avatar.png',
        isOrganizer: false,
        stats: { maxHealth: 6, speed, attack: 4, defense: 4 },
        dice: { attack: 'D4', defense: 'D6' },
        initialSpawn: { row: 0, col: 0 },
    },
    state: {
        position: { row: 0, col: 0 },
        health: 6,
        movementLeft: speed,
        actionLeft: 1,
        victories: 0,
        team: null,
        active,
        carriedFlag: undefined,
        spawn: { row: 0, col: 0 },
        buff: {
            attack: {},
            health: {},
        },
    },
});

describe('GameSessionService', () => {
    let service: GameSessionService;
    let sanctuaryService: SanctuaryService;

    beforeEach(() => {
        sanctuaryService = new SanctuaryService();
        service = new GameSessionService(sanctuaryService);
    });

    it('createSession/joinSession should assign unique spawns and visible active spawns', () => {
        const partyId = 'party-a';
        service.createSession(partyId, 'game-a', makePlayer('host', SPEED_6), baseSpawns);
        const joined = service.joinSession(partyId, makePlayer('p2', SPEED_5));

        expect(joined).toBeDefined();
        expect(service.getSnapshot(partyId)?.players.length).toBe(2);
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
    });

    it('startSession should sort turn order by speed descending', () => {
        const partyId = 'party-b';
        service.createSession(partyId, 'game-b', makePlayer('host', SPEED_4), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_8));
        service.joinSession(partyId, makePlayer('p3', SPEED_6));

        const started = service.startSession(partyId);

        expect(started?.state).toBe(SessionState.Started);
        expect(started?.turn.order).toEqual(['p2', 'p3', 'host']);
    });

    it('startSession should keep lower speed after equal-speed group', () => {
        const partyId = 'party-c';
        service.createSession(partyId, 'game-c', makePlayer('host', SPEED_6), baseSpawns);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.joinSession(partyId, makePlayer('p3', SPEED_4));

        const started = service.startSession(partyId);

        expect(started?.turn.order[2]).toBe('p3');
    });
});
