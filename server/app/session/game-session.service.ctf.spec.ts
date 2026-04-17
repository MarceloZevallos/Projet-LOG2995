import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { GameObjects, GridCoord } from '@common/game';
import { GameMode, PartyPlayer, PartySnapshot, SessionState, TeamName, TurnPhase } from '@common/party';
import {
    advanceToTurnPhase,
    baseSpawns,
    GameSessionTestApi,
    makePlayer,
    makeVirtualPlayer,
    ONE_STEP,
    ORIGIN,
    REQUIRED_VICTORIES,
    SPEED_4,
    SPEED_5,
    SPEED_6,
    SPEED_8,
} from './game-session.service.spec.helpers';

const GRID_SIZE = 3;
const FOUR_PLAYERS = 4;
const DEFAULT_GRID = Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => ORIGIN));
const DEFAULT_FLAG_POSITION: GridCoord = { row: ORIGIN, col: ONE_STEP };

describe('GameSessionService CTF mode', () => {
    let service: GameSessionTestApi;
    let sanctuaryService: SanctuaryService;

    beforeEach(() => {
        sanctuaryService = new SanctuaryService();
        service = new GameSessionService(sanctuaryService) as unknown as GameSessionTestApi;
    });

    it('should create a CTF game with teams', () => {
        const partyId = 'ctf-teams';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.joinSession(partyId, makePlayer('p3', SPEED_5));
        service.joinSession(partyId, makePlayer('p4', SPEED_4));

        const started = service.startSession(partyId);

        expect(started?.mode).toBe(GameMode.Ctf);
        expect(started?.teams?.length).toBe(2);
        expect(started?.players.every((player) => !!player.state.team)).toBe(true);

        const firstTeamCount = started?.teams?.[0]?.players.length ?? 0;
        const secondTeamCount = started?.teams?.[1]?.players.length ?? 0;
        expect(firstTeamCount + secondTeamCount).toBe(FOUR_PLAYERS);
        expect(Math.abs(firstTeamCount - secondTeamCount)).toBeLessThanOrEqual(1);
    });

    it('executeAttack should reject combat between teammates in CTF mode', () => {
        const partyId = 'ctf-no-friendly-fire';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const teammate = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(teammate).toBeDefined();
        if (!snapshot || !host || !teammate) return;

        host.state.team = TeamName.TheOlympians;
        teammate.state.team = TeamName.TheOlympians;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        teammate.state.position = { row: ORIGIN, col: ONE_STEP };
        host.state.active = true;
        teammate.state.active = false;
        snapshot.turn.order = ['host', 'p2'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;

        const updated = service.executeAttack(partyId, 'host', 'p2');

        expect(updated).toBeUndefined();
        expect(service.getSnapshot(partyId)?.combat).toBeUndefined();
        expect(service.getSnapshot(partyId)?.turn.phase).toBe(TurnPhase.Turn);
    });

    it('requestFlagTransfer should reject requests initiated by virtual players in CTF', () => {
        const partyId = 'ctf-transfer-virtual-requester';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makeVirtualPlayer('jv-1', SPEED_6, 'aggressive'));
        service.startSession(partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(virtualPlayer).toBeDefined();
        if (!snapshot || !host || !virtualPlayer) return;

        host.state.team = TeamName.TheOlympians;
        virtualPlayer.state.team = TeamName.TheOlympians;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        virtualPlayer.state.position = { row: ORIGIN, col: ONE_STEP };
        virtualPlayer.state.carriedFlag = { ...virtualPlayer.state.position };

        const requested = service.requestFlagTransfer(partyId, virtualPlayer.attributes.id, host.attributes.id);

        expect(requested).toBeUndefined();
        expect(service.getSnapshot(partyId)?.flagTransferRequest).toBeUndefined();
    });

    it('movePlayer should pick up the flag and end the game when the carrier returns to spawn', () => {
        const partyId = 'ctf-capture';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const opponent = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(opponent).toBeDefined();
        if (!snapshot || !host || !opponent) return;

        host.state.spawn = { row: ORIGIN, col: ORIGIN };
        host.state.position = { row: ORIGIN, col: ORIGIN };
        host.state.active = true;
        opponent.state.position = { row: 2, col: 2 };
        opponent.state.active = false;
        snapshot.turn.order = ['host', 'p2'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;
        snapshot.flag = { ...DEFAULT_FLAG_POSITION };

        const afterPickup = service.movePlayer(partyId, 'host', { ...DEFAULT_FLAG_POSITION });
        expect(afterPickup?.players.find((player) => player.attributes.id === 'host')?.state.carriedFlag).toEqual(DEFAULT_FLAG_POSITION);
        expect(afterPickup?.flag).toBeUndefined();

        const afterCapture = service.movePlayer(partyId, 'host', { row: ORIGIN, col: ORIGIN });
        expect(afterCapture?.state).toBe(SessionState.Finished);
        expect(afterCapture?.turn.phase).toBe(TurnPhase.Ended);
        expect(afterCapture?.endedWithoutWinner).not.toBe(true);
        expect(service.getWinner(partyId)?.attributes.id).toBe('host');
    });

    it('requestFlagTransfer and respondToFlagTransfer should transfer the flag between adjacent teammates', () => {
        const partyId = 'ctf-transfer';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const teammate = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(teammate).toBeDefined();
        if (!snapshot || !host || !teammate) return;

        host.state.team = TeamName.TheOlympians;
        teammate.state.team = TeamName.TheOlympians;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        teammate.state.position = { row: ORIGIN, col: ONE_STEP };
        host.state.carriedFlag = { ...host.state.position };
        teammate.state.carriedFlag = undefined;

        const requested = service.requestFlagTransfer(partyId, host.attributes.id, teammate.attributes.id);
        expect(requested?.flagTransferRequest).toBeDefined();

        const accepted = service.respondToFlagTransfer(partyId, teammate.attributes.id, true);
        expect(requested?.players.find((player) => player.attributes.id === host.attributes.id)?.state.actionLeft).toBe(ORIGIN);
        expect(accepted?.players.find((player) => player.attributes.id === host.attributes.id)?.state.carriedFlag).toBeUndefined();
        expect(
            accepted?.players.find((player) => player.attributes.id === teammate.attributes.id)?.state.carriedFlag,
        ).toEqual(teammate.state.position);
    });

    it('requestFlagTransfer should reject requests initiated by virtual players in CTF', () => {
        const partyId = 'ctf-transfer-virtual-requester';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makeVirtualPlayer('jv-1', SPEED_6, 'aggressive'));
        service.startSession(partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const virtualPlayer = snapshot?.players.find((player) => player.attributes.id === 'jv-1');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(virtualPlayer).toBeDefined();
        if (!snapshot || !host || !virtualPlayer) return;

        host.state.team = TeamName.TheOlympians;
        virtualPlayer.state.team = TeamName.TheOlympians;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        virtualPlayer.state.position = { row: ORIGIN, col: ONE_STEP };
        virtualPlayer.state.carriedFlag = { ...virtualPlayer.state.position };

        const requested = service.requestFlagTransfer(partyId, virtualPlayer.attributes.id, host.attributes.id);

        expect(requested).toBeUndefined();
        expect(service.getSnapshot(partyId)?.flagTransferRequest).toBeUndefined();
    });

    it('requestEndTurn should auto-clear pending flag transfer requests at end of turn', () => {
        const partyId = 'ctf-transfer-timeout';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const teammate = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(teammate).toBeDefined();
        if (!snapshot || !host || !teammate) return;

        host.state.team = TeamName.TheOlympians;
        teammate.state.team = TeamName.TheOlympians;
        host.state.position = { row: ORIGIN, col: ORIGIN };
        teammate.state.position = { row: ORIGIN, col: ONE_STEP };
        host.state.carriedFlag = { ...host.state.position };
        host.state.active = true;
        teammate.state.active = false;
        snapshot.turn.order = ['host', 'p2'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;

        service.requestFlagTransfer(partyId, host.attributes.id, teammate.attributes.id);
        expect(service.getSnapshot(partyId)?.flagTransferRequest).toBeDefined();

        service.requestEndTurn(partyId, host.attributes.id);

        expect(service.getSnapshot(partyId)?.flagTransferRequest).toBeUndefined();
    });

    it('should drop the flag on the defeated carrier tile after a combat loss', () => {
        const partyId = 'ctf-flag-drop';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const attacker = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(attacker).toBeDefined();
        if (!snapshot || !host || !attacker) return;

        snapshot.debugMode = true;
        snapshot.turn.order = ['p2', 'host'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;

        host.state.position = { row: ORIGIN, col: ORIGIN };
        host.state.health = ONE_STEP;
        host.state.carriedFlag = { row: ORIGIN, col: ORIGIN };
        host.state.active = false;

        attacker.state.position = { row: ORIGIN, col: ONE_STEP };
        attacker.state.active = true;

        service.executeAttack(partyId, attacker.attributes.id, host.attributes.id);
        const combat = service.getSnapshot(partyId)?.combat;
        expect(combat).toBeDefined();
        if (!combat) return;
        combat.remainingSeconds = ONE_STEP;

        const updated = service.tickTurnState(partyId);

        expect(updated?.flag).toEqual({ row: ORIGIN, col: ORIGIN });
        expect(updated?.players.find((player) => player.attributes.id === host.attributes.id)?.state.carriedFlag).toBeUndefined();
    });

    it('resolveCombatRound should not finish the session in CTF when a player reaches three victories', () => {
        const partyId = 'ctf-no-victory-threshold-finish';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(target).toBeDefined();
        if (!snapshot || !host || !target) return;

        snapshot.debugMode = true;
        host.state.team = TeamName.TheOlympians;
        target.state.team = TeamName.TheTitans;
        host.state.victories = REQUIRED_VICTORIES - ONE_STEP;
        host.state.position = { row: ONE_STEP, col: ONE_STEP };
        target.state.position = { row: ONE_STEP, col: 2 };
        target.state.health = ONE_STEP;
        host.state.active = true;
        target.state.active = false;
        snapshot.turn.order = ['host', 'p2'];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;

        service.executeAttack(partyId, host.attributes.id, target.attributes.id);
        const combat = service.getSnapshot(partyId)?.combat;
        expect(combat).toBeDefined();
        if (!combat) return;
        combat.remainingSeconds = ONE_STEP;

        const updated = service.tickTurnState(partyId);

        expect(updated?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(REQUIRED_VICTORIES);
        expect(updated?.state).toBe(SessionState.Started);
        expect(updated?.turn.phase).toBe(TurnPhase.PreTurn);
        expect(service.getWinner(partyId)).toBeUndefined();
    });

    it('leaveSession should end CTF sessions without winner when a team is fully eliminated by abandons', () => {
        const partyId = 'ctf-team-eliminated';
        createCtfSession(service, partyId);
        service.joinSession(partyId, makePlayer('p2', SPEED_6));
        service.joinSession(partyId, makePlayer('p3', SPEED_5));
        service.joinSession(partyId, makePlayer('p4', SPEED_4));
        service.startSession(partyId);

        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === 'host');
        const p2 = snapshot?.players.find((player) => player.attributes.id === 'p2');
        const p3 = snapshot?.players.find((player) => player.attributes.id === 'p3');
        const p4 = snapshot?.players.find((player) => player.attributes.id === 'p4');
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        expect(p2).toBeDefined();
        expect(p3).toBeDefined();
        expect(p4).toBeDefined();
        if (!snapshot || !host || !p2 || !p3 || !p4) return;

        assignTeams(snapshot, [host, p2], [p3, p4]);

        service.leaveSession(partyId, host.attributes.id);
        const afterSecondAbandon = service.leaveSession(partyId, p2.attributes.id);

        expect(afterSecondAbandon?.state).toBe(SessionState.Finished);
        expect(afterSecondAbandon?.turn.phase).toBe(TurnPhase.Ended);
        expect(afterSecondAbandon?.endedWithoutWinner).toBe(true);
    });
});

function createCtfSession(service: GameSessionTestApi, partyId: string, flagPosition: GridCoord = DEFAULT_FLAG_POSITION): void {
    const objects: GameObjects = {
        spawn: [...baseSpawns],
        flag: [{ ...flagPosition }],
        attackSanctuaries: [],
        healthSanctuaries: [],
    };

    service.createSession({
        partyId,
        gameId: `game-${partyId}`,
        mode: GameMode.Ctf,
        host: makePlayer('host', SPEED_8, true, true),
        spawnPoints: [...baseSpawns],
        grid: DEFAULT_GRID.map((row) => [...row]),
        objects,
        sanctuaries: [],
    });
}

function assignTeams(
    snapshot: PartySnapshot,
    firstTeamPlayers: PartyPlayer[],
    secondTeamPlayers: PartyPlayer[],
): void {
    for (const player of firstTeamPlayers) {
        player.state.team = TeamName.TheOlympians;
    }
    for (const player of secondTeamPlayers) {
        player.state.team = TeamName.TheTitans;
    }

    snapshot.teams = [
        { name: TeamName.TheOlympians, players: firstTeamPlayers },
        { name: TeamName.TheTitans, players: secondTeamPlayers },
    ];
}
