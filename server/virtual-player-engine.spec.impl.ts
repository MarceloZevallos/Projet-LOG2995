import {
    CombatPosture,
    GameMode,
    TeamName,
} from '@common/party';
import { TILE_DOOR_CLOSED_ID, TILE_ICE_ID, TILE_WALL_ID } from './app/session/game-session.utils';
import { VirtualPlayerEngine } from './app/session/virtual-player-engine';
import {
    createCallbacks,
    createCombatState,
    createGrid,
    createPlayer,
    createSessionEntry,
    createSnapshot,
} from './app/session/virtual-player-engine.test-utils';

const ICE_GRID_SIZE = 5;
const SMALL_ICE_GRID_SIZE = 3;

describe('VirtualPlayerEngine', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('handleTurnTick should ignore non-virtual active players and reset pending turn state', () => {
        const snapshot = createSnapshot({
            players: [
                createPlayer('p1', { row: 0, col: 0 }),
                createPlayer('p2', { row: 0, col: 1 }),
            ],
        });
        const sessionState = createSessionEntry(snapshot);
        sessionState.pendingVirtualTurnPlayerId = 'stale-player';
        sessionState.pendingVirtualTurnDelaySeconds = 2;

        const engine = new VirtualPlayerEngine(createCallbacks());
        const result = engine.handleTurnTick(sessionState);

        expect(result).toBeNull();
        expect(sessionState.pendingVirtualTurnPlayerId).toBeNull();
        expect(sessionState.pendingVirtualTurnDelaySeconds).toBeNull();
    });

    it('handleTurnTick should execute an adjacent attack for aggressive virtual players', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const target = createPlayer('p2', { row: 0, col: 1 });
        const snapshot = createSnapshot({ players: [attacker, target] });
        const sessionState = createSessionEntry(snapshot);
        const attackedSnapshot = createSnapshot({ players: [attacker, target] });
        const callbacks = createCallbacks();
        callbacks.executeAttack.mockReturnValue(attackedSnapshot);
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(callbacks.executeAttack).toHaveBeenCalledWith(snapshot.id, 'jv-1', 'p2');
        expect(result).toBe(attackedSnapshot);
    });

    it('handleTurnTick should move a virtual player one step at a time toward a distant target', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const target = createPlayer('p2', { row: 0, col: 2 });
        const snapshot = createSnapshot({ players: [attacker, target] });
        const sessionState = createSessionEntry(snapshot);
        const movedSnapshot = snapshot;
        const origin = { ...attacker.state.position };
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            const updatedPlayer = movedSnapshot.players.find((player) => player.attributes.id === 'jv-1');
            if (updatedPlayer) {
                updatedPlayer.state.position = { ...newPosition };
            }
            return movedSnapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const firstResult = engine.handleTurnTick(sessionState);
        const firstPlayer = movedSnapshot.players.find((player) => player.attributes.id === 'jv-1');
        const firstPosition = firstPlayer?.state.position ? { ...firstPlayer.state.position } : undefined;

        const secondResult = engine.handleTurnTick(sessionState);
        const secondPlayer = movedSnapshot.players.find((player) => player.attributes.id === 'jv-1');
        const secondPosition = secondPlayer?.state.position ? { ...secondPlayer.state.position } : undefined;

        expect(callbacks.movePlayer).toHaveBeenCalledTimes(2);
        expect(firstResult).toBe(movedSnapshot);
        expect(secondResult).toBe(movedSnapshot);
        expect(firstPosition).toBeDefined();
        expect(secondPosition).toBeDefined();
        if (!firstPosition || !secondPosition) return;

        expect(Math.abs(firstPosition.row - origin.row) + Math.abs(firstPosition.col - origin.col)).toBe(1);
        expect(Math.abs(secondPosition.row - firstPosition.row) + Math.abs(secondPosition.col - firstPosition.col)).toBe(1);
    });

    it('handleTurnTick should consider zero-cost ice tiles as valid movement targets', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const target = createPlayer('p2', { row: 0, col: 2 });
        const snapshot = createSnapshot({ players: [attacker, target] });
        const sessionState = createSessionEntry(snapshot);
        sessionState.grid[1][0] = TILE_ICE_ID;
        const movedSnapshot = snapshot;
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            const updatedPlayer = movedSnapshot.players.find((player) => player.attributes.id === 'jv-1');
            if (updatedPlayer) {
                updatedPlayer.state.position = { ...newPosition };
            }
            return movedSnapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(callbacks.movePlayer).toHaveBeenCalledWith(snapshot.id, 'jv-1', { row: 0, col: 1 }, false, expect.anything());
        expect(result).toBe(movedSnapshot);
        expect(movedSnapshot.players.find((player) => player.attributes.id === 'jv-1')?.state.position).toEqual({ row: 0, col: 1 });
    });

    it('handleTurnTick should keep advancing through an ice corridor toward a target', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const snapshot = createSnapshot({ players: [attacker] });
        snapshot.objects = {
            attackSanctuaries: [{ row: 0, col: 2 }],
            healthSanctuaries: [],
            spawn: [],
        };
        const sessionState = createSessionEntry(snapshot);
        sessionState.grid[0][1] = TILE_ICE_ID;
        const movedSnapshot = snapshot;
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            const updatedPlayer = movedSnapshot.players.find((player) => player.attributes.id === 'jv-1');
            if (updatedPlayer) {
                updatedPlayer.state.position = { ...newPosition };
            }
            return movedSnapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(callbacks.movePlayer).toHaveBeenCalledWith(snapshot.id, 'jv-1', { row: 0, col: 1 }, false, expect.anything());
        expect(result).toBe(movedSnapshot);
        expect(movedSnapshot.players.find((player) => player.attributes.id === 'jv-1')?.state.position).toEqual({ row: 0, col: 1 });
    });

    it('handleTurnTick should continue moving after entering an ice tile', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 1 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const target = createPlayer('p2', { row: 0, col: 4 });
        const snapshot = createSnapshot({ players: [attacker, target] });
        const sessionState = createSessionEntry(snapshot);
        sessionState.grid = createGrid(ICE_GRID_SIZE);
        sessionState.grid[1][0] = TILE_ICE_ID;
        sessionState.grid[2][0] = TILE_ICE_ID;
        sessionState.grid[3][0] = TILE_ICE_ID;
        const movedSnapshot = snapshot;
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            const updatedPlayer = movedSnapshot.players.find((player) => player.attributes.id === 'jv-1');
            if (updatedPlayer) {
                updatedPlayer.state.position = { ...newPosition };
            }
            return movedSnapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const firstResult = engine.handleTurnTick(sessionState);
        const secondResult = engine.handleTurnTick(sessionState);

        expect(callbacks.movePlayer).toHaveBeenCalledTimes(2);
        expect(firstResult).toBe(movedSnapshot);
        expect(secondResult).toBe(movedSnapshot);
        expect(movedSnapshot.players.find((player) => player.attributes.id === 'jv-1')?.state.position).toEqual({ row: 0, col: 3 });
    });

    it('handleTurnTick should keep the same virtual player active while it still has movement left', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const target = createPlayer('p2', { row: 2, col: 2 });
        const snapshot = createSnapshot({ players: [attacker, target] });
        const sessionState = createSessionEntry(snapshot);
        const movedSnapshot = snapshot;
        const callbacks = createCallbacks();
        callbacks.advanceToNextPlayer.mockImplementation((currentSnapshot) => {
            currentSnapshot.turn.currentIndex = (currentSnapshot.turn.currentIndex + 1) % currentSnapshot.turn.order.length;
            return currentSnapshot;
        });
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            const updatedPlayer = movedSnapshot.players.find((player) => player.attributes.id === 'jv-1');
            if (updatedPlayer) {
                updatedPlayer.state.position = { ...newPosition };
                updatedPlayer.state.movementLeft -= 1;
            }
            return movedSnapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const firstResult = engine.handleTurnTick(sessionState);
        const firstIndex = firstResult?.turn.currentIndex;
        const secondResult = engine.handleTurnTick(sessionState);

        expect(firstIndex).toBe(0);
        expect(secondResult?.turn.currentIndex).toBe(0);
        expect(callbacks.movePlayer).toHaveBeenCalledTimes(2);
    });

    it('handleTurnTick should allow backtracking on ice when previous tile is the only valid move', () => {
        const attacker = createPlayer('jv-1', { row: 1, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const snapshot = createSnapshot({ players: [attacker] });
        snapshot.objects = {
            attackSanctuaries: [{ row: 0, col: 0 }],
            healthSanctuaries: [],
            spawn: [],
        };

        const sessionState = createSessionEntry(snapshot);
        sessionState.grid = createGrid(SMALL_ICE_GRID_SIZE);
        sessionState.grid[0][1] = TILE_ICE_ID;
        sessionState.grid[0][2] = TILE_WALL_ID;
        sessionState.grid[1][0] = TILE_WALL_ID;
        sessionState.grid[1][1] = TILE_WALL_ID;
        sessionState.lastVirtualMoveByPlayerId.set('jv-1', { row: 0, col: 0 });

        const movedSnapshot = snapshot;
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            const updatedPlayer = movedSnapshot.players.find((player) => player.attributes.id === 'jv-1');
            if (updatedPlayer) {
                updatedPlayer.state.position = { ...newPosition };
            }
            return movedSnapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(callbacks.movePlayer).toHaveBeenCalledWith(snapshot.id, 'jv-1', { row: 0, col: 0 }, false, expect.anything());
        expect(result).toBe(movedSnapshot);
        expect(movedSnapshot.players.find((player) => player.attributes.id === 'jv-1')?.state.position).toEqual({ row: 0, col: 0 });
    });

    it('handleTurnTick should attack an adjacent blocker in CTF when no path can be taken', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const blocker = createPlayer('p2', { row: 0, col: 1 });
        const snapshot = createSnapshot({ players: [attacker, blocker] });
        snapshot.mode = GameMode.Ctf;
        attacker.state.carriedFlag = { ...attacker.state.position };
        attacker.state.spawn = { row: 2, col: 2 };
        attacker.state.movementLeft = 0;
        attacker.state.actionLeft = 1;

        const sessionState = createSessionEntry(snapshot);
        const callbacks = createCallbacks();
        callbacks.executeAttack.mockImplementation(() => {
            snapshot.combat = createCombatState('jv-1', 'p2');
            return snapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(callbacks.executeAttack).toHaveBeenCalledWith(snapshot.id, 'jv-1', 'p2');
        expect(callbacks.advanceToNextPlayer).not.toHaveBeenCalled();
        expect(result).toBe(snapshot);
    });

    it('handleTurnTick should reroute to a different reachable tile when the first ideal FFA step is blocked', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const target = createPlayer('p2', { row: 2, col: 2 });
        const snapshot = createSnapshot({ players: [attacker, target] });
        attacker.state.actionLeft = 0;
        const sessionState = createSessionEntry(snapshot);
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            if (callbacks.movePlayer.mock.calls.length === 1) {
                return undefined;
            }

            attacker.state.position = { ...newPosition };
            return snapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        expect(callbacks.movePlayer).toHaveBeenCalledTimes(2);
        const firstAttempt = callbacks.movePlayer.mock.calls[0][2];
        expect(firstAttempt).toEqual({ row: 1, col: 0 });
    });

    it('handleTurnTick should reroute in CTF when the direct return tile is blocked', () => {
        const carrier = createPlayer('jv-1', { row: 1, col: 1 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const blocker = createPlayer('p2', { row: 0, col: 2 });
        const snapshot = createSnapshot({ players: [carrier, blocker] });
        snapshot.mode = GameMode.Ctf;
        carrier.state.actionLeft = 0;
        carrier.state.movementLeft = 1;
        carrier.state.carriedFlag = { ...carrier.state.position };
        carrier.state.spawn = { row: 1, col: 2 };

        const sessionState = createSessionEntry(snapshot);
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            if (newPosition.row === 1 && newPosition.col === 2) {
                return undefined;
            }

            carrier.state.position = { ...newPosition };
            return snapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        const attemptedMoves = callbacks.movePlayer.mock.calls.map((call) => call[2]);
        expect(attemptedMoves).toContainEqual({ row: 1, col: 2 });
        const reroutes = attemptedMoves.filter((move) => !(move.row === 1 && move.col === 2));
        expect(reroutes.length).toBeGreaterThan(0);
    });

    it('handleTurnTick should avoid a corridor tile reserved for a higher-priority CTF flag carrier', () => {
        const carrier = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const attacker = createPlayer('jv-2', { row: 1, col: 1 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const enemy = createPlayer('p2', { row: 0, col: 3 });
        const snapshot = createSnapshot({ players: [carrier, attacker, enemy] });
        snapshot.mode = GameMode.Ctf;
        carrier.state.team = TeamName.TheOlympians;
        attacker.state.team = TeamName.TheOlympians;
        enemy.state.team = TeamName.TheTitans;
        carrier.state.carriedFlag = { ...carrier.state.position };
        carrier.state.spawn = { row: 0, col: 2 };
        attacker.state.actionLeft = 0;
        snapshot.turn.order = ['jv-1', 'jv-2', 'p2'];
        snapshot.turn.currentIndex = 1;

        const sessionState = createSessionEntry(snapshot);
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            attacker.state.position = { ...newPosition };
            return snapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        const attemptedStep = callbacks.movePlayer.mock.calls[0]?.[2];
        if (attemptedStep) {
            expect(attemptedStep).not.toEqual({ row: 0, col: 1 });
        } else {
            expect(callbacks.movePlayer).not.toHaveBeenCalled();
        }
    });

    it('handleTurnTick should locally yield and sidestep for an allied CTF flag carrier blocking the lane', () => {
        const carrier = createPlayer('jv-1', { row: 1, col: 2 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const helper = createPlayer('jv-2', { row: 1, col: 1 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const enemy = createPlayer('p2', { row: 1, col: 4 });
        const snapshot = createSnapshot({ players: [carrier, helper, enemy] });
        snapshot.mode = GameMode.Ctf;
        carrier.state.team = TeamName.TheOlympians;
        helper.state.team = TeamName.TheOlympians;
        enemy.state.team = TeamName.TheTitans;
        carrier.state.carriedFlag = { ...carrier.state.position };
        carrier.state.spawn = { row: 1, col: 3 };
        helper.state.actionLeft = 0;
        helper.state.movementLeft = 1;
        snapshot.turn.order = ['jv-1', 'jv-2', 'p2'];
        snapshot.turn.currentIndex = 1;

        const sessionState = createSessionEntry(snapshot);
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, playerId, newPosition) => {
            if (playerId === 'jv-2' && newPosition.row === 1 && newPosition.col === 2) {
                return undefined;
            }

            helper.state.position = { ...newPosition };
            return snapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        expect(callbacks.movePlayer).toHaveBeenCalled();
        const attemptedMoves = callbacks.movePlayer.mock.calls.map((call) => call[2]);
        expect(attemptedMoves.some((step) => step.row === 1 && step.col === 2)).toBe(false);
        expect(attemptedMoves.some((step) => step.row === 0 && step.col === 1 || step.row === 2 && step.col === 1)).toBe(true);
    });

    it('handleTurnTick should keep CTF flag progress when reservation intent differs from combat chase', () => {
        const laneRunner = createPlayer('jv-2', { row: 1, col: 1 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const ally = createPlayer('jv-1', { row: 0, col: 1 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const enemy = createPlayer('p2', { row: 0, col: 0 });
        const snapshot = createSnapshot({ players: [laneRunner, ally, enemy] });
        snapshot.mode = GameMode.Ctf;
        snapshot.flag = { row: 1, col: 3 };
        snapshot.turn.order = ['jv-2', 'jv-1', 'p2'];
        snapshot.turn.currentIndex = 0;
        laneRunner.state.team = TeamName.TheOlympians;
        ally.state.team = TeamName.TheOlympians;
        enemy.state.team = TeamName.TheTitans;
        laneRunner.state.actionLeft = 0;
        laneRunner.state.movementLeft = 1;

        const sessionState = createSessionEntry(snapshot);
        sessionState.grid = createGrid(5);
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, playerId, newPosition) => {
            if (playerId === 'jv-2') {
                laneRunner.state.position = { ...newPosition };
            }
            return snapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleTurnTick(sessionState);

        expect(result).toBe(snapshot);
        expect(callbacks.movePlayer).toHaveBeenCalled();
        const firstMove = callbacks.movePlayer.mock.calls[0]?.[2];
        expect(firstMove).toEqual({ row: 1, col: 2 });
    });

    it('handleTurnTick should approach then open a closed CTF corridor door on the way to the flag', () => {
        const runner = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const enemy = createPlayer('p2', { row: 3, col: 3 });
        const snapshot = createSnapshot({ players: [runner, enemy] });
        snapshot.mode = GameMode.Ctf;
        snapshot.flag = { row: 0, col: 3 };
        snapshot.turn.order = ['jv-1', 'p2'];
        snapshot.turn.currentIndex = 0;
        runner.state.team = TeamName.TheOlympians;
        enemy.state.team = TeamName.TheTitans;
        runner.state.actionLeft = 1;
        runner.state.movementLeft = 1;

        const sessionState = createSessionEntry(snapshot);
        sessionState.grid = createGrid(4);
        for (let col = 0; col < sessionState.grid.length; col++) {
            for (let row = 0; row < sessionState.grid[col].length; row++) {
                sessionState.grid[col][row] = TILE_WALL_ID;
            }
        }
        sessionState.grid[0][0] = 0;
        sessionState.grid[1][0] = 0;
        sessionState.grid[2][0] = TILE_DOOR_CLOSED_ID;
        sessionState.grid[3][0] = 0;

        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            runner.state.position = { ...newPosition };
            return snapshot;
        });
        callbacks.reverseDoor.mockImplementation(() => {
            sessionState.grid[2][0] = 0;
            return snapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        engine.handleTurnTick(sessionState);
        engine.handleTurnTick(sessionState);

        expect(callbacks.movePlayer).toHaveBeenCalledWith(snapshot.id, 'jv-1', { row: 0, col: 1 }, false, expect.anything());
        expect(callbacks.reverseDoor).toHaveBeenCalledWith(snapshot.id, 'jv-1', { row: 0, col: 2 });
    });

    it('handleTurnTick should flag a virtual player as stuck after repeated no-progress attempts on the same objective', () => {
        const attacker = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        attacker.state.actionLeft = 0;
        const target = createPlayer('p2', { row: 0, col: 2 });
        const snapshot = createSnapshot({ players: [attacker, target] });
        const sessionState = createSessionEntry(snapshot);
        const callbacks = createCallbacks();
        callbacks.movePlayer.mockReturnValue(undefined);
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        engine.handleTurnTick(sessionState);
        engine.handleTurnTick(sessionState);

        const stuckState = sessionState.virtualStuckStateByPlayerId?.get('jv-1');
        expect(stuckState?.repeatedBlockedTileAttempts).toBeGreaterThan(0);
        expect(stuckState?.lastBlockedTileKey).toBeTruthy();
        expect(stuckState?.recoveryTurnsRemaining).toBeGreaterThan(0);
    });

    it('handleTurnTick should use recovery rerouting that avoids the last blocked and previous tiles when possible', () => {
        const attacker = createPlayer('jv-1', { row: 1, col: 1 }, { isVirtual: true, virtualProfile: 'aggressive' });
        attacker.state.actionLeft = 0;
        const target = createPlayer('p2', { row: 2, col: 2 });
        const snapshot = createSnapshot({ players: [attacker, target] });
        const sessionState = createSessionEntry(snapshot);
        sessionState.virtualStuckStateByPlayerId?.set('jv-1', {
            lastObjectiveKey: 'classic:destination:2:2',
            turnsOnSameTileWithSameObjective: 2,
            lastPositionKey: '1:1',
            previousPositionKey: '1:0',
            recentPositionKeys: ['1:0', '1:1'],
            twoTileOscillationCount: 0,
            lastBlockedTileKey: '1:2',
            repeatedBlockedTileAttempts: 2,
            lastBlockingUnitId: 'p2',
            repeatedBlockingUnitTurns: 2,
            recoveryTurnsRemaining: 1,
        });

        const callbacks = createCallbacks();
        callbacks.movePlayer.mockImplementation((_partyId, _playerId, newPosition) => {
            attacker.state.position = { ...newPosition };
            return snapshot;
        });
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        engine.handleTurnTick(sessionState);

        expect(callbacks.movePlayer).toHaveBeenCalled();
        const movedStep = callbacks.movePlayer.mock.calls[0][2];
        expect(movedStep).not.toEqual({ row: 1, col: 2 });
        expect(movedStep).not.toEqual({ row: 1, col: 0 });
    });

    it('handleCombatTick should submit virtual combat choices and resolve round once both sides submitted', () => {
        const playerOne = createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true, virtualProfile: 'aggressive' });
        const playerTwo = createPlayer('jv-2', { row: 0, col: 1 }, { isVirtual: true, virtualProfile: 'defensive' });
        const combat = createCombatState(playerOne.attributes.id, playerTwo.attributes.id);
        const snapshot = createSnapshot({
            combat,
            players: [playerOne, playerTwo],
        });
        const sessionState = createSessionEntry(snapshot);
        const resolvedSnapshot = createSnapshot({
            combat,
            players: [playerOne, playerTwo],
        });
        const callbacks = createCallbacks();
        callbacks.resolveCombatRound.mockReturnValue(resolvedSnapshot);
        jest.spyOn(Math, 'random').mockReturnValue(0);

        const engine = new VirtualPlayerEngine(callbacks);
        const result = engine.handleCombatTick(sessionState);

        expect(combat.posture.p1).toBe(CombatPosture.Offensive);
        expect(combat.posture.p2).toBe(CombatPosture.Defensive);
        expect(combat.choices.p1Submitted).toBe(true);
        expect(combat.choices.p2Submitted).toBe(true);
        expect(callbacks.resolveCombatRound).toHaveBeenCalledWith(sessionState);
        expect(result).toBe(resolvedSnapshot);
    });

    it('handleCombatTick should clear pending combat delays when no combat is active', () => {
        const snapshot = createSnapshot({
            players: [createPlayer('jv-1', { row: 0, col: 0 }, { isVirtual: true })],
        });
        const sessionState = createSessionEntry(snapshot);
        sessionState.pendingVirtualCombatDelayByPlayer.set('jv-1', 2);

        const engine = new VirtualPlayerEngine(createCallbacks());
        const result = engine.handleCombatTick(sessionState);

        expect(result).toBeNull();
        expect(sessionState.pendingVirtualCombatDelayByPlayer.size).toBe(0);
    });
});
