import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { GameMode, PartyPlayer, PartySnapshot, SessionState, TeamName, TurnPhase } from '@common/party';
import {
    advanceToTurnPhase,
    baseSpawns,
    makePlayer,
    makeVirtualPlayer,
    ONE_STEP,
    ORIGIN,
    SPEED_4,
    SPEED_8,
    THREE_STEPS,
    TWO_STEPS,
} from './game-session.service.spec.helpers';

describe('GameSessionService virtual players CTF', () => {
    let service: GameSessionService;
    let sanctuaryService: SanctuaryService;

    beforeEach(() => {
        sanctuaryService = new SanctuaryService();
        service = new GameSessionService(sanctuaryService);
    });

    it('tickTurnState should make an aggressive virtual player move toward the enemy flag holder in CTF', () => {
        const partyId = 'party-virtual-ctf-aggressive-flag-holder';
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            createCtfVirtualSession(service, partyId, 'aggressive', SPEED_8);

            const snapshot = service.getSnapshot(partyId);
            const host = snapshot?.players.find((player) => player.attributes.id === 'host');
            const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
            expect(snapshot).toBeDefined();
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!snapshot || !host || !virtualPlayer) return;

            assignTeams(snapshot, [virtualPlayer], [host]);
            snapshot.turn.order = ['jv-1', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            virtualPlayer.state.active = true;
            host.state.active = false;

            virtualPlayer.state.position = { row: ORIGIN, col: ORIGIN };
            host.state.position = { row: ORIGIN, col: TWO_STEPS };
            host.state.carriedFlag = { ...host.state.position };
            snapshot.flag = undefined;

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

    it('tickTurnState should move a defensive virtual player toward the enemy flag holder spawn in CTF', () => {
        const partyId = 'party-virtual-ctf-defensive-guard';
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            createCtfVirtualSession(service, partyId, 'defensive', ONE_STEP);

            const snapshot = service.getSnapshot(partyId);
            const host = snapshot?.players.find((player) => player.attributes.id === 'host');
            const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
            expect(snapshot).toBeDefined();
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!snapshot || !host || !virtualPlayer) return;

            assignTeams(snapshot, [virtualPlayer], [host]);
            snapshot.turn.order = ['jv-1', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            virtualPlayer.state.active = true;
            host.state.active = false;

            virtualPlayer.state.position = { row: TWO_STEPS, col: TWO_STEPS };
            host.state.position = { row: ORIGIN, col: TWO_STEPS };
            host.state.spawn = { row: ORIGIN, col: ORIGIN };
            host.state.carriedFlag = { ...host.state.position };
            snapshot.flag = undefined;

            const initialDistance =
                Math.abs(virtualPlayer.state.position.row - host.state.spawn.row)
                + Math.abs(virtualPlayer.state.position.col - host.state.spawn.col);
            const updated = service.tickTurnState(partyId);
            const updatedVirtualPlayer = updated?.players.find((player) => player.attributes.id === 'jv-1');
            const nextPosition = updatedVirtualPlayer?.state.position;
            if (!nextPosition) return;

            const updatedDistance = Math.abs(nextPosition.row - host.state.spawn.row) + Math.abs(nextPosition.col - host.state.spawn.col);
            expect(updatedDistance).toBeLessThan(initialDistance);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should make a defensive virtual player target the nearest free tile when enemy spawn is occupied in CTF', () => {
        const partyId = 'party-virtual-ctf-defensive-guard-nearest-free';
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            createCtfVirtualSession(service, partyId, 'defensive', ONE_STEP);

            const snapshot = service.getSnapshot(partyId);
            const host = snapshot?.players.find((player) => player.attributes.id === 'host');
            const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
            expect(snapshot).toBeDefined();
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!snapshot || !host || !virtualPlayer) return;

            assignTeams(snapshot, [virtualPlayer], [host]);
            snapshot.turn.order = ['jv-1', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            virtualPlayer.state.active = true;
            host.state.active = false;

            virtualPlayer.state.position = { row: TWO_STEPS, col: TWO_STEPS };
            host.state.position = { row: ORIGIN, col: ORIGIN };
            host.state.spawn = { row: ORIGIN, col: ORIGIN };
            host.state.carriedFlag = { ...host.state.position };
            snapshot.flag = undefined;

            const nearestFreeGuardCandidates = [
                { row: ONE_STEP, col: ORIGIN },
                { row: ORIGIN, col: ONE_STEP },
            ];
            const initialDistanceToNearestFree = Math.min(
                ...nearestFreeGuardCandidates.map((candidate) =>
                    Math.abs(virtualPlayer.state.position.row - candidate.row)
                    + Math.abs(virtualPlayer.state.position.col - candidate.col)),
            );

            const updated = service.tickTurnState(partyId);
            const updatedVirtualPlayer = updated?.players.find((player) => player.attributes.id === 'jv-1');
            const nextPosition = updatedVirtualPlayer?.state.position;
            if (!nextPosition) return;

            const updatedDistanceToNearestFree = Math.min(
                ...nearestFreeGuardCandidates.map((candidate) =>
                    Math.abs(nextPosition.row - candidate.row) + Math.abs(nextPosition.col - candidate.col)),
            );

            expect(updatedDistanceToNearestFree).toBeLessThan(initialDistanceToNearestFree);
            expect(nextPosition).not.toEqual(host.state.spawn);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('tickTurnState should auto-accept flag transfer requests targeting a virtual player in CTF', () => {
        const partyId = 'party-virtual-ctf-auto-transfer-accept';
        createCtfVirtualSession(service, partyId, 'aggressive', SPEED_8);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(virtualPlayer).toBeDefined();
        if (!snapshot || !host || !virtualPlayer) return;

        assignTeams(snapshot, [host, virtualPlayer], []);
        snapshot.turn.order = ['host', 'jv-1'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;
        host.state.active = true;
        virtualPlayer.state.active = false;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        virtualPlayer.state.position = { row: ORIGIN, col: ONE_STEP };
        host.state.carriedFlag = { ...host.state.position };
        virtualPlayer.state.carriedFlag = undefined;

        service.requestFlagTransfer(partyId, host.attributes.id, virtualPlayer.attributes.id);
        expect(service.getSnapshot(partyId)?.flagTransferRequest).toBeDefined();

        service.tickTurnState(partyId);

        const acceptedSnapshot = service.getSnapshot(partyId);
        expect(acceptedSnapshot?.flagTransferRequest).toBeUndefined();
        expect(acceptedSnapshot?.players.find((player) => player.attributes.id === host.attributes.id)?.state.carriedFlag).toBeUndefined();
        expect(acceptedSnapshot?.players.find((player) => player.attributes.id === virtualPlayer.attributes.id)?.state.carriedFlag).toEqual(
            virtualPlayer.state.position,
        );
    });

    it('tickTurnState should make a virtual flag carrier return to spawn and win in CTF', () => {
        const partyId = 'party-virtual-ctf-carrier-return';
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

        try {
            createCtfVirtualSession(service, partyId, 'aggressive', ONE_STEP);

            const snapshot = service.getSnapshot(partyId);
            const host = snapshot?.players.find((player) => player.attributes.id === 'host');
            const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
            expect(snapshot).toBeDefined();
            expect(host).toBeDefined();
            expect(virtualPlayer).toBeDefined();
            if (!snapshot || !host || !virtualPlayer) return;

            assignTeams(snapshot, [virtualPlayer], [host]);
            snapshot.turn.order = ['jv-1', 'host'];
            snapshot.turn.currentIndex = ORIGIN;
            snapshot.turn.phase = TurnPhase.Turn;
            virtualPlayer.state.active = true;
            host.state.active = false;

            virtualPlayer.state.spawn = { row: ORIGIN, col: ORIGIN };
            virtualPlayer.state.position = { row: ORIGIN, col: ONE_STEP };
            virtualPlayer.state.carriedFlag = { ...virtualPlayer.state.position };
            host.state.position = { row: TWO_STEPS, col: TWO_STEPS };
            snapshot.flag = undefined;

            const updated = service.tickTurnState(partyId);

            expect(updated?.state).toBe(SessionState.Finished);
            expect(updated?.turn.phase).toBe(TurnPhase.Ended);
            expect(service.getWinner(partyId)?.attributes.id).toBe('jv-1');
        } finally {
            randomSpy.mockRestore();
        }
    });
});

function createCtfVirtualSession(
    service: GameSessionService,
    partyId: string,
    profile: 'aggressive' | 'defensive',
    virtualSpeed: number,
): void {
    const grid = Array.from({ length: THREE_STEPS }, () => Array.from({ length: THREE_STEPS }, () => ORIGIN));
    service.createSession({
        sanctuaries: [],
        partyId,
        gameId: `game-${partyId}`,
        mode: GameMode.Ctf,
        host: makePlayer('host', SPEED_4),
        spawnPoints: [...baseSpawns],
        grid,
        objects: {
            spawn: [...baseSpawns],
            flag: [{ row: ONE_STEP, col: ONE_STEP }],
            attackSanctuaries: [],
            healthSanctuaries: [],
        },
        virtualPlayers: [makeVirtualPlayer('jv-1', virtualSpeed, profile)],
    });
    service.startSession(partyId);
    advanceToTurnPhase(service, partyId);
}

function assignTeams(snapshot: PartySnapshot, olympians: PartyPlayer[], titans: PartyPlayer[]): void {
    const olympianIds = new Set(olympians.map((player) => player.attributes.id));
    const titanIds = new Set(titans.map((player) => player.attributes.id));

    for (const player of snapshot.players) {
        if (olympianIds.has(player.attributes.id)) {
            player.state.team = TeamName.TheOlympians;
        } else if (titanIds.has(player.attributes.id)) {
            player.state.team = TeamName.TheTitans;
        }
    }

    snapshot.teams = [
        { name: TeamName.TheOlympians, players: olympians },
        { name: TeamName.TheTitans, players: titans },
    ];
}
