import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameSessionService } from '@app/session/game-session.service';
import { GameObjects, GridCoord, Sanctuary } from '@common/game';
import { BuffChoice, GameMode, PartySnapshot, TurnPhase } from '@common/party';
import { BuffType } from '@common/player';
import {
    advanceToTurnPhase,
    baseSpawns,
    makePlayer,
    ONE_STEP,
    ORIGIN,
    SPEED_4,
    SPEED_8,
    THREE_STEPS,
    TWO_STEPS,
} from './game-session.service.spec.helpers';
import {
    TILE_BASE_ID,
    TILE_DOOR_CLOSED_ID,
    TILE_DOOR_OPENED_ID,
} from './game-session.utils';

const HOST_ID = 'host';
const PARTY_WITH_BUFF = 'party-with-buff';
const PARTY_WITH_DOOR = 'party-with-door';
const PARTY_WITHOUT_DOOR = 'party-without-door';
const PARTY_DOOR_BLOCKED_BY_PLAYER = 'party-door-blocked-by-player';
const PARTY_DOOR_BLOCKED_BY_FLAG = 'party-door-blocked-by-flag';
const PARTY_BUFF_MOVEMENT_LOCK = 'party-buff-movement-lock';
const PARTY_WITH_HEALTH_BUFF = 'party-with-health-buff';
const PARTY_WITH_DOUBLE_ATTACK_BUFF = 'party-with-double-attack-buff';
const PARTY_WITH_NON_ADJACENT_DOOR = 'party-with-non-adjacent-door';
const REGULAR_BUFFED_STAT = 5;
const GUEST_ID = 'p2';

describe('GameSessionService environment interactions after session creation', () => {
    let service: GameSessionService;
    let sanctuaryService: SanctuaryService;

    beforeEach(() => {
        sanctuaryService = new SanctuaryService();
        service = new GameSessionService(sanctuaryService);
    });

    it('executeBuff should enter buff phase and consume the current player action', () => {
        const sanctuaryPos = { row: ORIGIN, col: ONE_STEP };
        setupStartedClassicSession(PARTY_WITH_BUFF, createGrid(), [{ pos: sanctuaryPos, type: BuffType.Attack }]);
        setHostPosition(PARTY_WITH_BUFF, { row: ORIGIN, col: ORIGIN });

        const updated = service.executeBuff(PARTY_WITH_BUFF, HOST_ID, sanctuaryPos);
        const host = updated?.players.find((player) => player.attributes.id === HOST_ID);

        expect(updated?.turn.phase).toBe(TurnPhase.Buff);
        expect(updated?.buff).toEqual({
            pId: HOST_ID,
            sanctuaryPos,
            choice: BuffChoice.None,
            playerSubmitted: false,
        });
        expect(host?.state.actionLeft).toBe(ORIGIN);
    });

    it('chooseBuffOption should apply a regular attack buff and start sanctuary cooldown', () => {
        const sanctuaryPos = { row: ORIGIN, col: ONE_STEP };
        setupStartedClassicSession(PARTY_WITH_BUFF, createGrid(), [{ pos: sanctuaryPos, type: BuffType.Attack }]);
        setHostPosition(PARTY_WITH_BUFF, { row: ORIGIN, col: ORIGIN });

        service.executeBuff(PARTY_WITH_BUFF, HOST_ID, sanctuaryPos);
        const updated = service.chooseBuffOption(PARTY_WITH_BUFF, HOST_ID, BuffChoice.Regular);
        const host = updated?.players.find((player) => player.attributes.id === HOST_ID);

        expect(host?.attributes.stats.attack).toBe(REGULAR_BUFFED_STAT);
        expect(host?.attributes.stats.defense).toBe(REGULAR_BUFFED_STAT);
        expect(updated?.buff?.playerSubmitted).toBe(true);
        expect(updated?.sanctuaries[ORIGIN].timeSinceUsed).toBe(ORIGIN);
    });

    it('chooseBuffOption should cancel and restore player action when player chooses cancel', () => {
        const sanctuaryPos = { row: ORIGIN, col: ONE_STEP };
        setupStartedClassicSession(PARTY_WITH_BUFF, createGrid(), [{ pos: sanctuaryPos, type: BuffType.Attack }]);
        setHostPosition(PARTY_WITH_BUFF, { row: ORIGIN, col: ORIGIN });

        service.executeBuff(PARTY_WITH_BUFF, HOST_ID, sanctuaryPos);
        const updated = service.chooseBuffOption(PARTY_WITH_BUFF, HOST_ID, BuffChoice.Cancel);
        const host = updated?.players.find((player) => player.attributes.id === HOST_ID);

        expect(updated?.turn.phase).toBe(TurnPhase.Turn);
        expect(updated?.buff).toBeUndefined();
        expect(host?.state.actionLeft).toBe(ONE_STEP);
    });

    it('chooseBuffOption should apply a doubled attack bonus in double-or-nothing success case', () => {
        const sanctuaryPos = { row: ORIGIN, col: ONE_STEP };
        setupStartedClassicSession(PARTY_WITH_BUFF, createGrid(), [{ pos: sanctuaryPos, type: BuffType.Attack }]);
        setHostPosition(PARTY_WITH_BUFF, { row: ORIGIN, col: ORIGIN });

        const before = service.getSnapshot(PARTY_WITH_BUFF)?.players.find((player) => player.attributes.id === HOST_ID);
        const initialAttack = before?.attributes.stats.attack;
        const initialDefense = before?.attributes.stats.defense;
        expect(before).toBeDefined();
        expect(initialAttack).toBeDefined();
        expect(initialDefense).toBeDefined();
        if (initialAttack === undefined || initialDefense === undefined) return;

        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(ONE_STEP);
        try {
            service.executeBuff(PARTY_WITH_BUFF, HOST_ID, sanctuaryPos);
            const updated = service.chooseBuffOption(PARTY_WITH_BUFF, HOST_ID, BuffChoice.DoubleOrNothing);
            const host = updated?.players.find((player) => player.attributes.id === HOST_ID);

            expect(host?.attributes.stats.attack).toBe(initialAttack + 2);
            expect(host?.attributes.stats.defense).toBe(initialDefense + 2);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('movePlayer should reject movement while buff choice is pending', () => {
        const sanctuaryPos = { row: ORIGIN, col: ONE_STEP };
        setupStartedClassicSession(PARTY_BUFF_MOVEMENT_LOCK, createGrid(), [{ pos: sanctuaryPos, type: BuffType.Attack }]);
        setHostPosition(PARTY_BUFF_MOVEMENT_LOCK, { row: ORIGIN, col: ORIGIN });

        service.executeBuff(PARTY_BUFF_MOVEMENT_LOCK, HOST_ID, sanctuaryPos);
        const moved = service.movePlayer(PARTY_BUFF_MOVEMENT_LOCK, HOST_ID, { row: ONE_STEP, col: ORIGIN });

        const snapshot = service.getSnapshot(PARTY_BUFF_MOVEMENT_LOCK);
        const host = snapshot?.players.find((player) => player.attributes.id === HOST_ID);
        expect(moved).toBeUndefined();
        expect(host?.state.position).toEqual({ row: ORIGIN, col: ORIGIN });
    });

    it('movePlayer should reject movement onto a sanctuary tile', () => {
        const sanctuaryPos = { row: ONE_STEP, col: ONE_STEP };
        setupStartedClassicSession(PARTY_BUFF_MOVEMENT_LOCK, createGrid(), [{ pos: sanctuaryPos, type: BuffType.Attack }]);
        setHostPosition(PARTY_BUFF_MOVEMENT_LOCK, { row: ORIGIN, col: ONE_STEP });

        const moved = service.movePlayer(PARTY_BUFF_MOVEMENT_LOCK, HOST_ID, { row: ONE_STEP, col: ONE_STEP });

        const snapshot = service.getSnapshot(PARTY_BUFF_MOVEMENT_LOCK);
        const host = snapshot?.players.find((player) => player.attributes.id === HOST_ID);
        expect(moved).toBeUndefined();
        expect(host?.state.position).toEqual({ row: ORIGIN, col: ONE_STEP });
    });

    it('tickTurnState should auto-cancel a pending buff when the timer expires', () => {
        const sanctuaryPos = { row: ORIGIN, col: ONE_STEP };
        setupStartedClassicSession(PARTY_WITH_BUFF, createGrid(), [{ pos: sanctuaryPos, type: BuffType.Attack }]);
        setHostPosition(PARTY_WITH_BUFF, { row: ORIGIN, col: ORIGIN });

        service.executeBuff(PARTY_WITH_BUFF, HOST_ID, sanctuaryPos);
        const beforeTick = service.getSnapshot(PARTY_WITH_BUFF);
        expect(beforeTick).toBeDefined();
        if (!beforeTick) return;
        beforeTick.turn.turnRemainingSeconds = ONE_STEP;

        const updated = service.tickTurnState(PARTY_WITH_BUFF);
        const host = updated?.players.find((player) => player.attributes.id === HOST_ID);

        expect(updated?.turn.phase).toBe(TurnPhase.Turn);
        expect(updated?.buff).toBeUndefined();
        expect(host?.state.actionLeft).toBe(ONE_STEP);
    });

    it('reverseDoor should toggle an adjacent closed door and expose the new tile value', () => {
        const grid = createGrid();
        const doorPos = { row: ORIGIN, col: ONE_STEP };
        grid[doorPos.col][doorPos.row] = TILE_DOOR_CLOSED_ID;
        setupStartedClassicSession(PARTY_WITH_DOOR, grid, []);
        setHostPosition(PARTY_WITH_DOOR, { row: ORIGIN, col: ORIGIN });

        setGuestPosition(PARTY_WITH_DOOR, { row: TWO_STEPS, col: TWO_STEPS });

        const updated = service.reverseDoor(PARTY_WITH_DOOR, HOST_ID, doorPos);
        const host = updated?.players.find((player) => player.attributes.id === HOST_ID);

        expect(updated).toBeDefined();
        expect(host?.state.actionLeft).toBe(ORIGIN);
        expect(service.getTileType(PARTY_WITH_DOOR, doorPos)).toBe(TILE_DOOR_OPENED_ID);
    });

    it('reverseDoor should invert a door and use an action', () => {
        const grid = createGrid();
        const doorPos = { row: ORIGIN, col: ONE_STEP };
        grid[doorPos.col][doorPos.row] = TILE_DOOR_OPENED_ID;
        setupStartedClassicSession(PARTY_WITH_DOOR, grid, []);
        setHostPosition(PARTY_WITH_DOOR, { row: ORIGIN, col: ORIGIN });
        setGuestPosition(PARTY_WITH_DOOR, { row: TWO_STEPS, col: TWO_STEPS });

        const updated = service.reverseDoor(PARTY_WITH_DOOR, HOST_ID, doorPos);
        const host = updated?.players.find((player) => player.attributes.id === HOST_ID);

        expect(updated).toBeDefined();
        expect(host?.state.actionLeft).toBe(ORIGIN);
        expect(service.getTileType(PARTY_WITH_DOOR, doorPos)).toBe(TILE_DOOR_CLOSED_ID);
    });

    it('reverseDoor should not allow interaction when the door cell  is not next to the player', () => {
        const grid = createGrid();
        const doorPos = { row: TWO_STEPS, col: TWO_STEPS };
        grid[doorPos.col][doorPos.row] = TILE_DOOR_CLOSED_ID;
        setupStartedClassicSession(PARTY_WITH_NON_ADJACENT_DOOR, grid, []);
        setHostPosition(PARTY_WITH_NON_ADJACENT_DOOR, { row: ORIGIN, col: ORIGIN });

        const updated = service.reverseDoor(PARTY_WITH_NON_ADJACENT_DOOR, HOST_ID, doorPos);
        const snapshot = service.getSnapshot(PARTY_WITH_NON_ADJACENT_DOOR);
        const host = snapshot?.players.find((player) => player.attributes.id === HOST_ID);

        expect(updated).toBeUndefined();
        expect(host?.state.actionLeft).toBe(ONE_STEP);
        expect(service.getTileType(PARTY_WITH_NON_ADJACENT_DOOR, doorPos)).toBe(TILE_DOOR_CLOSED_ID);
    });

    it('reverseDoor should reject interaction on a non-door tile', () => {
        const targetPos = { row: ORIGIN, col: ONE_STEP };
        setupStartedClassicSession(PARTY_WITHOUT_DOOR, createGrid(), []);
        setHostPosition(PARTY_WITHOUT_DOOR, { row: ORIGIN, col: ORIGIN });

        const updated = service.reverseDoor(PARTY_WITHOUT_DOOR, HOST_ID, targetPos);
        const snapshot = service.getSnapshot(PARTY_WITHOUT_DOOR);
        const host = snapshot?.players.find((player) => player.attributes.id === HOST_ID);

        expect(updated).toBeUndefined();
        expect(host?.state.actionLeft).toBe(ONE_STEP);
        expect(service.getTileType(PARTY_WITHOUT_DOOR, targetPos)).toBe(TILE_BASE_ID);
    });

    it('reverseDoor should reject door closing when a player occupies the door tile', () => {
        const grid = createGrid();
        const doorPos = { row: ORIGIN, col: ONE_STEP };
        grid[doorPos.col][doorPos.row] = TILE_DOOR_OPENED_ID;
        setupStartedClassicSession(PARTY_DOOR_BLOCKED_BY_PLAYER, grid, []);
        setHostPosition(PARTY_DOOR_BLOCKED_BY_PLAYER, { row: ORIGIN, col: ORIGIN });

        const snapshot = service.getSnapshot(PARTY_DOOR_BLOCKED_BY_PLAYER);
        const guest = snapshot?.players.find((player) => player.attributes.id === GUEST_ID);
        expect(snapshot).toBeDefined();
        expect(guest).toBeDefined();
        if (!snapshot || !guest) return;
        guest.state.position = { ...doorPos };

        const updated = service.reverseDoor(PARTY_DOOR_BLOCKED_BY_PLAYER, HOST_ID, doorPos);
        expect(updated).toBeUndefined();
        expect(service.getTileType(PARTY_DOOR_BLOCKED_BY_PLAYER, doorPos)).toBe(TILE_DOOR_OPENED_ID);
    });

    it('reverseDoor should reject door closing when the free CTF flag occupies the door tile', () => {
        const grid = createGrid();
        const doorPos = { row: ORIGIN, col: ONE_STEP };
        grid[doorPos.col][doorPos.row] = TILE_DOOR_OPENED_ID;
        setupStartedCtfSession(PARTY_DOOR_BLOCKED_BY_FLAG, grid, { ...doorPos });
        setHostPosition(PARTY_DOOR_BLOCKED_BY_FLAG, { row: ORIGIN, col: ORIGIN });

        const snapshot = service.getSnapshot(PARTY_DOOR_BLOCKED_BY_FLAG);
        expect(snapshot).toBeDefined();
        if (!snapshot) return;
        snapshot.mode = GameMode.Ctf;
        snapshot.flag = { ...doorPos };

        const updated = service.reverseDoor(PARTY_DOOR_BLOCKED_BY_FLAG, HOST_ID, doorPos);
        expect(updated).toBeUndefined();
        expect(service.getTileType(PARTY_DOOR_BLOCKED_BY_FLAG, doorPos)).toBe(TILE_DOOR_OPENED_ID);
    });

    it('chooseBuffOption should give 2 health but not exceed maximum haelth', () => {
        const sanctuaryPos = { row: ORIGIN, col: ONE_STEP };
        setupStartedClassicSession(PARTY_WITH_HEALTH_BUFF, createGrid(), [{ pos: sanctuaryPos, type: BuffType.Health }]);
        setHostPosition(PARTY_WITH_HEALTH_BUFF, { row: ORIGIN, col: ORIGIN });

        const snapshot = service.getSnapshot(PARTY_WITH_HEALTH_BUFF);
        const hostBefore = snapshot?.players.find((player) => player.attributes.id === HOST_ID);

        expect(hostBefore).toBeDefined();

        if (!hostBefore) return;

        hostBefore.state.health = hostBefore.attributes.stats.maxHealth - ONE_STEP;

        service.executeBuff(PARTY_WITH_HEALTH_BUFF, HOST_ID, sanctuaryPos);

        const updated = service.chooseBuffOption(PARTY_WITH_HEALTH_BUFF, HOST_ID, BuffChoice.Regular);
        const hostAfter = updated?.players.find((player) => player.attributes.id === HOST_ID);

        expect(hostAfter?.state.health).toBe(hostAfter?.attributes.stats.maxHealth);
    });

    it('executeBuff should not let a player have two active attack sanctuary buffs at once', () => {
        const firstSanctuary = { row: ORIGIN, col: ONE_STEP };
        const secondSanctuary = { row: ONE_STEP, col: ORIGIN };

        setupStartedClassicSession(PARTY_WITH_DOUBLE_ATTACK_BUFF, createGrid(), [
            { pos: firstSanctuary, type: BuffType.Attack },
            { pos: secondSanctuary, type: BuffType.Attack },
        ]);

        setHostPosition(PARTY_WITH_DOUBLE_ATTACK_BUFF, { row: ORIGIN, col: ORIGIN });

        service.executeBuff(PARTY_WITH_DOUBLE_ATTACK_BUFF, HOST_ID, firstSanctuary);
        const afterFirstChoice = service.chooseBuffOption(PARTY_WITH_DOUBLE_ATTACK_BUFF, HOST_ID, BuffChoice.Regular);
        const hostAfterFirstChoice = afterFirstChoice?.players.find((player) => player.attributes.id === HOST_ID);

        expect(hostAfterFirstChoice).toBeDefined();

        if (!hostAfterFirstChoice) return;

        hostAfterFirstChoice.state.actionLeft = ONE_STEP;
        service.setInteractionAvailability(PARTY_WITH_DOUBLE_ATTACK_BUFF, HOST_ID, true, true);

        const enteredSecondBuff = service.executeBuff(PARTY_WITH_DOUBLE_ATTACK_BUFF, HOST_ID, secondSanctuary);
        const snapshot = service.getSnapshot(PARTY_WITH_DOUBLE_ATTACK_BUFF);
        const hostAfterSecondAttempt = snapshot?.players.find((player) => player.attributes.id === HOST_ID);

        expect(enteredSecondBuff).toBeUndefined();
        expect(snapshot?.turn.phase).toBe(TurnPhase.Turn);
        expect(snapshot?.buff).toEqual({
            pId: HOST_ID,
            sanctuaryPos: firstSanctuary,
            choice: BuffChoice.Regular,
            playerSubmitted: true,
        });

        expect(hostAfterSecondAttempt?.attributes.stats.attack).toBe(REGULAR_BUFFED_STAT);
        expect(hostAfterSecondAttempt?.attributes.stats.defense).toBe(REGULAR_BUFFED_STAT);
        expect(hostAfterSecondAttempt?.state.actionLeft).toBe(ONE_STEP);
    });

    function setupStartedClassicSession(partyId: string, grid: number[][], sanctuaries: Sanctuary[]): PartySnapshot {
        const objects: GameObjects = {
            spawn: [...baseSpawns],
            attackSanctuaries: [],
            healthSanctuaries: [],
        };

        service.createSession({
            partyId,
            gameId: `game-${partyId}`,
            mode: GameMode.Classic,
            host: makePlayer(HOST_ID, SPEED_8, true, true),
            spawnPoints: [...baseSpawns],
            grid: grid.map((column) => [...column]),
            objects,
            sanctuaries,
        });
        service.joinSession(partyId, makePlayer('p2', SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        if (!snapshot) throw new Error(`Session ${partyId} was not created correctly`);
        return snapshot;
    }

    function setupStartedCtfSession(partyId: string, grid: number[][], flagPos: GridCoord): PartySnapshot {
        const objects: GameObjects = {
            spawn: [...baseSpawns],
            flag: [{ ...flagPos }],
            attackSanctuaries: [],
            healthSanctuaries: [],
        };

        service.createSession({
            partyId,
            gameId: `game-${partyId}`,
            mode: GameMode.Ctf,
            host: makePlayer(HOST_ID, SPEED_8, true, true),
            spawnPoints: [...baseSpawns],
            grid: grid.map((column) => [...column]),
            objects,
            sanctuaries: [],
        });
        service.joinSession(partyId, makePlayer(GUEST_ID, SPEED_4));
        service.startSession(partyId);
        advanceToTurnPhase(service, partyId);

        const snapshot = service.getSnapshot(partyId);
        expect(snapshot).toBeDefined();
        if (!snapshot) throw new Error(`CTF session ${partyId} was not created correctly`);
        return snapshot;
    }

    function setHostPosition(partyId: string, position: GridCoord): void {
        const snapshot = service.getSnapshot(partyId);
        const host = snapshot?.players.find((player) => player.attributes.id === HOST_ID);
        expect(snapshot).toBeDefined();
        expect(host).toBeDefined();
        if (!snapshot || !host) throw new Error('Host player not found');

        host.state.position = position;
        snapshot.turn.order = [HOST_ID, GUEST_ID];
        snapshot.turn.currentIndex = ORIGIN;
        snapshot.turn.phase = TurnPhase.Turn;
        host.state.active = true;
        host.state.actionLeft = ONE_STEP;
    }

    function setGuestPosition(partyId: string, position: GridCoord): void {
        const snapshot = service.getSnapshot(partyId);
        const guest = snapshot?.players.find((player) => player.attributes.id === GUEST_ID);
        expect(snapshot).toBeDefined();
        expect(guest).toBeDefined();
        if (!snapshot || !guest) throw new Error('Guest player not found');

        guest.state.position = position;
    }
});

function createGrid(): number[][] {
    return Array.from(
        { length: THREE_STEPS },
        () => Array.from({ length: THREE_STEPS }, () => TILE_BASE_ID),
    );
}
