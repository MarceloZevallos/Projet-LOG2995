import { GridCoord } from '@common/game';
import { PartyPlayer, PartySnapshot } from '@common/party';
import { Logger } from '@nestjs/common';

export interface GameSessionTestApi {
    createSession(...args: unknown[]): PartySnapshot;
    joinSession(...args: unknown[]): PartySnapshot | undefined;
    startSession(...args: unknown[]): PartySnapshot | undefined;
    tickTurnState(...args: unknown[]): PartySnapshot | undefined;
    getSnapshot(...args: unknown[]): PartySnapshot | undefined;
    executeAttack(...args: unknown[]): PartySnapshot | undefined;
    requestFlagTransfer(...args: unknown[]): PartySnapshot | undefined;
    respondToFlagTransfer(...args: unknown[]): PartySnapshot | undefined;
    movePlayer(...args: unknown[]): PartySnapshot | undefined;
    getWinner(...args: unknown[]): PartyPlayer | undefined;
    requestEndTurn(...args: unknown[]): PartySnapshot | undefined;
    leaveSession(...args: unknown[]): PartySnapshot | undefined;
}

export type PlayerInput = Omit<PartyPlayer, 'spawn' | 'position'>;

export const SPEED_4 = 4;
export const SPEED_5 = 5;
export const SPEED_6 = 6;
export const SPEED_8 = 8;
export const INSPECT_OUTSIDE_COORD = 99;
export const WATER_TILE_ROW = 5;
export const WATER_TILE_COL = 5;
export const TURN_START_TICKS = 3;
export const THREE_STEPS = 3;
export const ORIGIN = 0;
export const ONE_STEP = 1;
export const TWO_STEPS = 2;
export const COMBAT_TIMER_AFTER_ONE_TICK = 9;
export const COMBAT_TIMER_RESET = 10;
export const CLIENT_ONE_SHOT_ANIMATION_DURATION_MS = 1400;
export const CLIENT_ROUND_ANIMATION_LOAD_BUFFER_MS = 100;
export const MILLISECONDS_PER_SECOND = 1000;
export const ONE_EXCHANGE_COMBAT_ANIMATION_FREEZE_SECONDS = Math.ceil(
    (CLIENT_ONE_SHOT_ANIMATION_DURATION_MS * 2 + CLIENT_ROUND_ANIMATION_LOAD_BUFFER_MS) / MILLISECONDS_PER_SECOND,
);
export const STANDARD_COMBAT_ANIMATION_FREEZE_SECONDS = Math.ceil(
    (CLIENT_ONE_SHOT_ANIMATION_DURATION_MS * THREE_STEPS + CLIENT_ROUND_ANIMATION_LOAD_BUFFER_MS) / MILLISECONDS_PER_SECOND,
);
export const NEXT_COMBAT_TURN = 2;
export const SAFE_COMBAT_HEALTH = 20;
export const REQUIRED_VICTORIES = 3;
export const QUARTER_VISITED_PERCENTAGE = 25;
export const HALF_VISITED_PERCENTAGE = 50;

export const baseSpawns: GridCoord[] = [
    { row: 0, col: 0 },
    { row: 0, col: 1 },
    { row: 1, col: 0 },
    { row: 1, col: 1 },
];

export const makePlayer = (id: string, speed: number, active = true, isOrganizer = false): PlayerInput => ({
    attributes: {
        id,
        name: id,
        avatar: 'avatar.png',
        isOrganizer,
        stats: {
            maxHealth: 6,
            speed,
            attack: 4,
            defense: 4,
        },
        dice: {
            attack: 'D4',
            defense: 'D6',
        },
        initialSpawn: { row: ORIGIN, col: ORIGIN },
    },
    state: {
        position: { row: ORIGIN, col: ORIGIN },
        health: 6,
        movementLeft: speed,
        actionLeft: 1,
        victories: 0,
        team: null,
        active,
        carriedFlag: undefined,
        spawn: { row: ORIGIN, col: ORIGIN },
        buff: {
            attack: {},
            health: {},
        },
    },
});

export const makeVirtualPlayer = (
    id: string,
    speed: number,
    profile: 'aggressive' | 'defensive',
): PlayerInput => ({
    ...makePlayer(id, speed, false),
    attributes: {
        ...makePlayer(id, speed, false).attributes,
        isVirtual: true,
        virtualProfile: profile,
    },
});

export const advanceToTurnPhase = (service: GameSessionTestApi, partyId: string): void => {
    for (let tick = 0; tick < TURN_START_TICKS; tick++) {
        service.tickTurnState(partyId);
    }
};

export const createLoggerMock = (): Logger => ({ log: jest.fn() }) as unknown as Logger;

export const setupResolvedCombatRoundScenario = (service: GameSessionTestApi, partyId: string) => {
    service.createSession(partyId, `game-${partyId}`, makePlayer('host', SPEED_8), baseSpawns);
    service.joinSession(partyId, makePlayer('p2', SPEED_4));
    service.startSession(partyId);
    advanceToTurnPhase(service, partyId);

    const snapshot = service.getSnapshot(partyId);
    expect(snapshot).toBeDefined();
    const host = snapshot?.players.find((player) => player.attributes.id === 'host');
    const target = snapshot?.players.find((player) => player.attributes.id === 'p2');
    expect(host).toBeDefined();
    expect(target).toBeDefined();
    if (!host || !target || !snapshot) {
        throw new Error('Combat scenario setup failed');
    }

    snapshot.debugMode = true;
    host.attributes.stats.maxHealth = SAFE_COMBAT_HEALTH;
    host.state.health = SAFE_COMBAT_HEALTH;
    target.attributes.stats.maxHealth = SAFE_COMBAT_HEALTH;
    target.state.health = SAFE_COMBAT_HEALTH;
    host.state.position = { row: ORIGIN, col: ORIGIN };
    target.state.position = { row: ORIGIN, col: ONE_STEP };

    service.executeAttack(partyId, host.attributes.id, target.attributes.id);
    const combat = service.getSnapshot(partyId)?.combat;
    expect(combat).toBeDefined();
    if (!combat) {
        throw new Error('Combat state should be available');
    }
    combat.remainingSeconds = ONE_STEP;

    return { combat, host, snapshot, target };
};
