/* eslint-disable max-lines */
import { GridCoord } from '@common/game';
import { CombatPosture, PartyPlayer, SessionState, TurnPhase } from '@common/party';
import { GameSessionService } from './game-session.service';

type PlayerInput = Omit<PartyPlayer, 'spawn' | 'position'>;

const SPEED_4 = 4;
const SPEED_5 = 5;
const SPEED_6 = 6;
const SPEED_8 = 8;
const INSPECT_OUTSIDE_COORD = 99;
const WATER_TILE_ROW = 5;
const WATER_TILE_COL = 5;
const TURN_START_TICKS = 3;
const ORIGIN = 0;
const ONE_STEP = 1;
const TWO_STEPS = 2;
const COMBAT_TIMER_AFTER_ONE_TICK = 9;
const COMBAT_TIMER_RESET = 10;
const COMBAT_ANIMATION_FREEZE_SECONDS = 3;
const NEXT_COMBAT_TURN = 2;
const SAFE_COMBAT_HEALTH = 20;
const REQUIRED_VICTORIES = 3;

const makePlayer = (id: string, speed: number, active = true, isOrganizer = false): PlayerInput => ({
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
                hasFlag: false,
                spawn: { row: ORIGIN, col: ORIGIN },
        },
});

const baseSpawns: GridCoord[] = [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 1, col: 0 },
        { row: 1, col: 1 },
];

const advanceToTurnPhase = (service: GameSessionService, partyId: string): void => {
        for (let tick = 0; tick < TURN_START_TICKS; tick++) {
                service.tickTurnState(partyId);
        }
};

describe('GameSessionService', () => {
        let service: GameSessionService;

        beforeEach(() => {
                service = new GameSessionService();
        });

        it('createSession/joinSession should assign unique spawns and visible active spawns', () => {
                const partyId = 'party-a';
                service.createSession(partyId, 'game-a', makePlayer('host', SPEED_6), baseSpawns);
                const joined = service.joinSession(partyId, makePlayer('p2', SPEED_5));
                expect(joined).toBeDefined();

                const snapshot = service.getSnapshot(partyId);
                expect(snapshot).toBeDefined();
                expect(snapshot?.players.length).toBe(2);

                const uniqueSpawns = new Set(snapshot?.players.map((p) => `${p.state.spawn.row}:${p.state.spawn.col}`));
                expect(uniqueSpawns.size).toBe(2);
                expect(snapshot?.visibleSpawns.length).toBe(2);

                service.setPlayerActive(partyId, 'p2', false);
                const updated = service.getSnapshot(partyId);
                expect(updated?.visibleSpawns.length).toBe(1);
                expect(updated?.visibleSpawns[0]).toEqual(updated?.players.find((p) => p.attributes.id === 'host')?.state.spawn);
        });

        it('startSession should sort turn order by speed descending', () => {
                const partyId = 'party-b';
                service.createSession(partyId, 'game-b', makePlayer('host', SPEED_4), baseSpawns);
                service.joinSession(partyId, makePlayer('p2', SPEED_8));
                service.joinSession(partyId, makePlayer('p3', SPEED_6));

                const started = service.startSession(partyId);
                expect(started).toBeDefined();
                expect(started?.state).toBe(SessionState.Started);
                expect(started?.turn.order).toEqual(['p2', 'p3', 'host']);
        });

        it('startSession should keep lower speed after equal-speed group', () => {
                const partyId = 'party-c';
                service.createSession(partyId, 'game-c', makePlayer('host', SPEED_6), baseSpawns);
                service.joinSession(partyId, makePlayer('p2', SPEED_6));
                service.joinSession(partyId, makePlayer('p3', SPEED_4));

                const started = service.startSession(partyId);
                expect(started).toBeDefined();
                expect(started?.turn.order[2]).toBe('p3');
                expect(new Set(started?.turn.order.slice(0, 2))).toEqual(new Set(['host', 'p2']));
        });

        it('requestEndTurn should only work for current player during turn', () => {
                const partyId = 'party-d';
                service.createSession(partyId, 'game-d', makePlayer('host', SPEED_8), baseSpawns);
                service.joinSession(partyId, makePlayer('p2', SPEED_4));
                service.startSession(partyId);

                service.tickTurnState(partyId);
                service.tickTurnState(partyId);
                service.tickTurnState(partyId);

                const started = service.getSnapshot(partyId);
                expect(started?.turn.phase).toBe(TurnPhase.Turn);
                const current = started?.turn.order[started.turn.currentIndex] ?? 'host';
                const other = current === 'host' ? 'p2' : 'host';

                expect(service.requestEndTurn(partyId, other)).toBeUndefined();

                const ended = service.requestEndTurn(partyId, current);
                expect(ended).toBeDefined();
                expect(ended?.turn.phase).toBe(TurnPhase.PreTurn);
                expect(ended?.turn.currentIndex).toBe(1);
        });

        it('setInteractionAvailability should auto-end current turn when no move and no action are possible', () => {
                const partyId = 'party-f';
                service.createSession(partyId, 'game-f', makePlayer('host', SPEED_8), baseSpawns);
                service.joinSession(partyId, makePlayer('p2', SPEED_4));
                service.startSession(partyId);

                service.tickTurnState(partyId);
                service.tickTurnState(partyId);
                service.tickTurnState(partyId);

                const before = service.getSnapshot(partyId);
                expect(before?.turn.phase).toBe(TurnPhase.Turn);
                const current = before?.turn.order[before.turn.currentIndex] ?? 'host';

                const updated = service.setInteractionAvailability(partyId, current, false, false);
                expect(updated).toBeDefined();
                expect(updated?.turn.phase).toBe(TurnPhase.PreTurn);
                expect(updated?.turn.currentIndex).toBe(1);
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

        it('tickTurnState should freeze the combat timer right after a round is resolved', () => {
                const partyId = 'party-h-combat-freeze';
                service.createSession(partyId, 'game-h-combat-freeze', makePlayer('host', SPEED_8), baseSpawns);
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
                service.chooseCombatPosture(partyId, target.attributes.id, CombatPosture.Defensive);

                for (let tick = 0; tick < COMBAT_ANIMATION_FREEZE_SECONDS; tick++) {
                        const updated = service.tickTurnState(partyId);
                        expect(updated?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);
                }

                const afterFreeze = service.tickTurnState(partyId);
                expect(afterFreeze?.combat?.remainingSeconds).toBe(COMBAT_TIMER_AFTER_ONE_TICK);
        });

        it('tickTurnState should decrease the combat timer during combat', () => {
                const partyId = 'party-h-combat-timer';
                service.createSession(partyId, 'game-h-combat-timer', makePlayer('host', SPEED_8), baseSpawns);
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

                const updated = service.tickTurnState(partyId);
                expect(updated?.combat?.remainingSeconds).toBe(COMBAT_TIMER_AFTER_ONE_TICK);
                expect(updated?.turn.phase).toBe(TurnPhase.Combat);
        });

        it('tickTurnState should resolve the round when the combat timer expires', () => {
                const partyId = 'party-h-combat-timeout';
                service.createSession(partyId, 'game-h-combat-timeout', makePlayer('host', SPEED_8), baseSpawns);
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
                const combat = service.getSnapshot(partyId)?.combat;
                if (!combat) return;
                combat.remainingSeconds = ONE_STEP;

                const updated = service.tickTurnState(partyId);
                expect(updated?.combat?.lastRound).toBeDefined();
                expect(updated?.combat?.combatTurn).toBe(NEXT_COMBAT_TURN);
                expect(updated?.combat?.remainingSeconds).toBe(COMBAT_TIMER_RESET);
        });

        it('leaveSession should award the combat victory to the remaining participant on abandon', () => {
                const partyId = 'party-h-combat-abandon';
                service.createSession(partyId, 'game-h-combat-abandon', makePlayer('host', SPEED_8), baseSpawns);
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
                const updated = service.leaveSession(partyId, target.attributes.id);

                expect(updated?.combat).toBeUndefined();
                expect(updated?.combatFeedback?.result).toEqual({
                        endedByAbandon: true,
                        loserId: target.attributes.id,
                        winnerId: host.attributes.id,
                });
                expect(updated?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(1);
                expect(updated?.players.find((player) => player.attributes.id === target.attributes.id)?.state.abandoned).toBe(true);
                expect(updated?.state).toBe(SessionState.Finished);
                expect(updated?.endedWithoutWinner).toBe(true);
        });

        it('resolveCombatRound should finish the session when a player reaches three victories', () => {
                const partyId = 'party-h-combat-victory-threshold';
                service.createSession(partyId, 'game-h-combat-victory-threshold', makePlayer('host', SPEED_8), baseSpawns);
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

                snapshot.debugMode = true;
                host.state.victories = 2;
                host.state.position = { row: ORIGIN, col: ORIGIN };
                target.state.position = { row: ORIGIN, col: ONE_STEP };
                target.state.health = ONE_STEP;

                service.executeAttack(partyId, host.attributes.id, target.attributes.id);
                const combat = service.getSnapshot(partyId)?.combat;
                if (!combat) return;
                combat.remainingSeconds = ONE_STEP;

                const updated = service.tickTurnState(partyId);

                expect(updated?.state).toBe(SessionState.Finished);
                expect(updated?.turn.phase).toBe(TurnPhase.Ended);
                expect(updated?.endedWithoutWinner).not.toBe(true);
                expect(updated?.players.find((player) => player.attributes.id === host.attributes.id)?.state.victories).toBe(REQUIRED_VICTORIES);
                expect(service.getWinner(partyId)?.attributes.id).toBe(host.attributes.id);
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

        it('inspectAt should return player info when occupied and tile info otherwise', () => {
                const partyId = 'party-e';
                const grid = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => 0));
                grid[WATER_TILE_ROW][WATER_TILE_COL] = 1;
                const created = service.createSession(partyId, 'game-e', makePlayer('host', SPEED_6), baseSpawns, grid);
                const hostPos = created.players[0].state.position;

                const inspectPlayer = service.inspectAt(partyId, hostPos.row, hostPos.col);
                expect(inspectPlayer?.kind).toBe('player');
                if (inspectPlayer?.kind === 'player') {
                        expect(inspectPlayer.player.playerId).toBe('host');
                        expect(inspectPlayer.player.name).toBe('host');
                }

                const inspectTile = service.inspectAt(partyId, INSPECT_OUTSIDE_COORD, INSPECT_OUTSIDE_COORD);
                expect(inspectTile?.kind).toBe('tile');
                if (inspectTile?.kind === 'tile') {
                        expect(inspectTile.tile.row).toBe(INSPECT_OUTSIDE_COORD);
                        expect(inspectTile.tile.col).toBe(INSPECT_OUTSIDE_COORD);
                        expect(inspectTile.tile.movementCost).toBe(1);
                }

                const inspectWater = service.inspectAt(partyId, WATER_TILE_ROW, WATER_TILE_COL);
                expect(inspectWater?.kind).toBe('tile');
                if (inspectWater?.kind === 'tile') {
                        expect(inspectWater.tile.movementCost).toBe(2);
                        expect(inspectWater.tile.effect).toContain('Eau');
                }
        });

        it('leaveSession should disable debug mode when the organizer abandons', () => {
                const partyId = 'party-debug-leave';
                service.createSession(partyId, 'game-debug-leave', makePlayer('host', SPEED_6, true, true), baseSpawns);
                service.joinSession(partyId, makePlayer('guest', SPEED_5));

                const toggled = service.toggleDebugMode(partyId, 'host');
                expect(toggled?.debugMode).toBe(true);

                const updated = service.leaveSession(partyId, 'host');
                expect(updated).toBeDefined();
                expect(updated?.debugMode).toBe(false);
        });

        it('movePlayer should reject a debug teleport onto an occupied tile', () => {
                const partyId = 'party-debug-move';
                service.createSession(partyId, 'game-debug-move', makePlayer('host', SPEED_6, true, true), baseSpawns);
                service.joinSession(partyId, makePlayer('guest', SPEED_5));
                service.startSession(partyId);
                advanceToTurnPhase(service, partyId);

                const snapshot = service.getSnapshot(partyId);
                expect(snapshot).toBeDefined();
                const host = snapshot?.players.find((player) => player.attributes.id === 'host');
                const guest = snapshot?.players.find((player) => player.attributes.id === 'guest');
                expect(host).toBeDefined();
                expect(guest).toBeDefined();
                if (!host || !guest) return;

                host.state.position = { row: ORIGIN, col: ORIGIN };
                guest.state.position = { row: ORIGIN, col: ONE_STEP };
                service.toggleDebugMode(partyId, 'host');
                const loggerMock = { log: jest.fn() } as unknown as import('@nestjs/common').Logger;

                const moved = service.movePlayer(partyId, host.attributes.id, { row: ORIGIN, col: ONE_STEP }, loggerMock);
                expect(moved).toBeUndefined();
                expect(host.state.position).toEqual({ row: ORIGIN, col: ORIGIN });
        });
});
