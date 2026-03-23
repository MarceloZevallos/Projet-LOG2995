/* eslint-disable max-lines */
import { GridCoord } from '@common/game';
import { CombatFeedback, CombatPosture, InspectInfo, PartyId, PartyPlayer, PartySnapshot, PlayerId, SessionState, TurnPhase } from '@common/party';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
    applyCombatRound,
    applyCombatVictory,
    applyKnockoutConsequences,
    areCardinallyAdjacent,
    createAbandonCombatResult,
    getKnockedOutPlayerIds,
    resolveCombatResult,
    resolveCombatRound,
} from './combat-engine.service';
import {
    COMBAT_ROUND_ANIMATION_FREEZE_SECONDS,
    COMBAT_TURN_DURATION_SECONDS,
    createPlayerAtSpawn,
    getTileTypeAt,
    isPassableTile,
    isValidMove,
    PRE_TURN_DURATION_SECONDS,
    REQUIRED_VICTORIES_TO_WIN,
    shuffleInPlace,
    takeRandomSpawn,
    TILE_BASE_ID,
    TILE_INFO_BY_ID,
    TURN_DURATION_SECONDS,
    updateVisibleSpawns,
} from './game-session.utils';

type PlayerInput = Omit<PartyPlayer, 'spawn' | 'position'>;
interface InteractionState {
    canMove: boolean;
    canAct: boolean;
}

interface SessionEntry {
    snapshot: PartySnapshot;
    remainingSpawns: GridCoord[];
    grid: number[][];
    interactionByPlayer: Map<string, InteractionState>;
    combatFeedbackCounter: number;
    combatAnimationFreezeSeconds: number;
}

@Injectable()
export class GameSessionService {
    private readonly sessions = new Map<string, SessionEntry>();
    private logger = Inject(Logger);

    createSession(partyId: string, gameId: string, host: PlayerInput, spawnPoints: GridCoord[], grid: number[][] = []): PartySnapshot {
        if (this.sessions.has(partyId)) {
            throw new Error(`Session ${partyId} already exists`);
        }

        const remainingSpawns = spawnPoints.map((spawn) => ({ ...spawn }));
        const hostSpawn = takeRandomSpawn(remainingSpawns);
        if (!hostSpawn) {
            throw new Error('No spawn points available for this session');
        }

        const hostPlayer = createPlayerAtSpawn(host, hostSpawn);
        const snapshot: PartySnapshot = {
            id: partyId,
            gameId,
            state: SessionState.Waiting,
            players: [hostPlayer],
            turn: {
                order: [hostPlayer.attributes.id],
                currentIndex: 0,
                phase: TurnPhase.PreTurn,
                preTurnRemainingSeconds: PRE_TURN_DURATION_SECONDS,
                turnRemainingSeconds: TURN_DURATION_SECONDS,
            },
            visibleSpawns: [],
            debugMode: false,
        };
        updateVisibleSpawns(snapshot);

        const interactionByPlayer = new Map<string, InteractionState>();
        interactionByPlayer.set(hostPlayer.attributes.id, { canMove: true, canAct: true });

        this.sessions.set(partyId, {
            snapshot,
            remainingSpawns,
            grid,
            interactionByPlayer,
            combatFeedbackCounter: 0,
            combatAnimationFreezeSeconds: 0,
        });
        return snapshot;
    }

    getSnapshot(partyId: string): PartySnapshot | undefined {
        return this.sessions.get(partyId)?.snapshot;
    }

    toggleDebugMode(partyId: string, playerId: string): PartySnapshot | undefined {
        const entry = this.sessions.get(partyId);
        if (!entry) return undefined;

        const player = entry.snapshot.players.find((p) => p.attributes.id === playerId);
        if (!player?.attributes.isOrganizer) return undefined;

        entry.snapshot.debugMode = !entry.snapshot.debugMode;
        return entry.snapshot;
    }

    closeSession(partyId: string): void {
        this.sessions.delete(partyId);
    }

    getWinner(partyId: string): PartyPlayer | undefined {
        const snapshot = this.sessions.get(partyId)?.snapshot;
        if (!snapshot) return undefined;
        if (snapshot.endedWithoutWinner) return undefined;
        return snapshot.players.find((player) => player.state.victories >= REQUIRED_VICTORIES_TO_WIN);
    }

    joinSession(partyId: string, player: PlayerInput): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot, remainingSpawns } = sessionState;
        if (snapshot.state !== SessionState.Waiting) return undefined;

        if (snapshot.players.some((existingPlayer) => existingPlayer.attributes.id === player.attributes.id)) {
            return snapshot;
        }

        const assignedSpawn = takeRandomSpawn(remainingSpawns);
        if (!assignedSpawn) return undefined;

        const sessionPlayer = createPlayerAtSpawn(player, assignedSpawn);
        snapshot.players.push(sessionPlayer);
        snapshot.turn.order.push(sessionPlayer.attributes.id);
        sessionState.interactionByPlayer.set(sessionPlayer.attributes.id, { canMove: true, canAct: true });
        updateVisibleSpawns(snapshot);
        return snapshot;
    }

    setPlayerActive(partyId: string, playerId: string, active: boolean): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot } = sessionState;

        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player) return undefined;

        player.state.active = active;
        updateVisibleSpawns(snapshot);
        return snapshot;
    }

    leaveSession(partyId: string, playerId: string): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot, remainingSpawns } = sessionState;
        const combat = snapshot.combat;

        const leavingPlayer = snapshot.players.find((player) => player.attributes.id === playerId);
        if (!leavingPlayer || leavingPlayer.state.abandoned) return snapshot;
        const organizerLeft = !!leavingPlayer.attributes.isOrganizer;

        remainingSpawns.push({ ...leavingPlayer.state.spawn });
        sessionState.interactionByPlayer.delete(playerId);

        leavingPlayer.state.abandoned = true;
        leavingPlayer.state.active = false;
        leavingPlayer.state.movementLeft = 0;
        leavingPlayer.state.actionLeft = 0;
        if (organizerLeft) {
            snapshot.debugMode = false;
        }

        if (combat) {
            const opponentId = this.getCombatOpponentId(combat, playerId);
            if (opponentId) {
                const result = createAbandonCombatResult(opponentId, playerId);
                combat.result = result;
                applyCombatVictory(snapshot, result);
                this.setCombatFeedback(sessionState, combat.p1Id, combat.p2Id, result);
                return this.completeCombat(snapshot);
            }
        }

        const remainingPlayers = this.getNonAbandonedPlayers(snapshot);
        if (remainingPlayers.length === 0) {
            this.sessions.delete(partyId);
            return undefined;
        }
        if (remainingPlayers.length === 1) {
            return this.finishSession(snapshot, true);
        }

        if (snapshot.turn.order[snapshot.turn.currentIndex] === playerId) {
            return this.advanceToNextPlayer(snapshot);
        }

        updateVisibleSpawns(snapshot);
        return snapshot;
    }

    startSession(partyId: string): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot } = sessionState;
        if (snapshot.state !== SessionState.Waiting) return snapshot;

        // require at least two players in the session before starting
        if (snapshot.players.length < 2) return undefined;

        // build order from all players (ignore the `active` flag; turns will toggle it)
        const playersBySpeed = new Map<number, PartyPlayer[]>();
        for (const player of snapshot.players) {
            const speed = player.attributes.stats.speed;
            const bucket = playersBySpeed.get(speed);
            if (bucket) {
                bucket.push(player);
            } else {
                playersBySpeed.set(speed, [player]);
            }
        }

        const sortedSpeeds = [...playersBySpeed.keys()].sort((left, right) => right - left);
        const order: string[] = [];
        for (const speed of sortedSpeeds) {
            const bucket = playersBySpeed.get(speed);
            if (!bucket) continue;
            shuffleInPlace(bucket);
            order.push(...bucket.map((player) => player.attributes.id));
        }

        snapshot.turn.order = order;
        snapshot.turn.currentIndex = 0;
        snapshot.turn.phase = TurnPhase.PreTurn;
        snapshot.turn.preTurnRemainingSeconds = PRE_TURN_DURATION_SECONDS;
        snapshot.turn.turnRemainingSeconds = TURN_DURATION_SECONDS;
        snapshot.state = SessionState.Started;
        // mark the player whose turn is first as active, clear others
        snapshot.players.forEach((player) => {
            player.state.active = false;
            player.state.movementLeft = player.attributes.stats.speed;
            player.state.actionLeft = 1;
            player.state.abandoned = false;
        });
        const firstId = snapshot.turn.order[0];
        const firstPlayer = snapshot.players.find((p) => p.attributes.id === firstId);
        if (firstPlayer) firstPlayer.state.active = true;
        updateVisibleSpawns(snapshot);
        return snapshot;
    }

    endTurn(partyId: string, playerId?: string): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot } = sessionState;

        if (snapshot.state !== SessionState.Started || snapshot.turn.phase !== TurnPhase.Turn) {
            return undefined;
        }

        if (playerId) {
            const currentPlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
            if (currentPlayerId !== playerId) {
                return undefined;
            }
        }

        return this.advanceToNextPlayer(snapshot);
    }

    tickTurnState(partyId: string): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot } = sessionState;

        if (snapshot.state !== SessionState.Started) {
            return snapshot;
        }

        if (snapshot.debugMode && snapshot.turn.phase === TurnPhase.Turn) {
            return snapshot;
        }

        if (snapshot.turn.order.length === 0) {
            snapshot.state = SessionState.Finished;
            snapshot.turn.phase = TurnPhase.Ended;
            return snapshot;
        }

        if (snapshot.turn.phase === TurnPhase.PreTurn) {
            snapshot.turn.preTurnRemainingSeconds = Math.max(0, snapshot.turn.preTurnRemainingSeconds - 1);
            if (snapshot.turn.preTurnRemainingSeconds === 0) {
                snapshot.turn.phase = TurnPhase.Turn;
                snapshot.turn.turnRemainingSeconds = TURN_DURATION_SECONDS;
            }
            return snapshot;
        }

        if (snapshot.turn.phase === TurnPhase.Turn) {
            snapshot.turn.turnRemainingSeconds = Math.max(0, snapshot.turn.turnRemainingSeconds - 1);
            if (snapshot.turn.turnRemainingSeconds === 0) {
                return this.advanceToNextPlayer(snapshot);
            }
            return snapshot;
        }

        if (snapshot.turn.phase === TurnPhase.Combat && snapshot.combat) {
            if (sessionState.combatAnimationFreezeSeconds > 0) {
                sessionState.combatAnimationFreezeSeconds = Math.max(0, sessionState.combatAnimationFreezeSeconds - 1);
                return snapshot;
            }

            snapshot.combat.remainingSeconds = Math.max(0, snapshot.combat.remainingSeconds - 1);
            if (snapshot.combat.remainingSeconds === 0) {
                return this.resolveCombatRound(sessionState);
            }
            return snapshot;
        }

        return snapshot;
    }

    requestEndTurn(partyId: string, playerId: string): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot } = sessionState;

        if (snapshot.state !== SessionState.Started || snapshot.turn.phase !== TurnPhase.Turn) {
            return undefined;
        }

        const currentPlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        if (currentPlayerId !== playerId) {
            return undefined;
        }

        return this.advanceToNextPlayer(snapshot);
    }

    executeAttack(partyId: string, attackerId: string, targetId: string): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot, interactionByPlayer } = sessionState;

        if (snapshot.state !== SessionState.Started || snapshot.turn.phase !== TurnPhase.Turn || snapshot.combat) {
            return undefined;
        }

        if (attackerId === targetId) {
            return undefined;
        }

        const currentPlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        if (currentPlayerId !== attackerId) {
            return undefined;
        }

        const attacker = snapshot.players.find((player) => player.attributes.id === attackerId);
        const target = snapshot.players.find((player) => player.attributes.id === targetId);
        if (!attacker || !target) {
            return undefined;
        }
        if (attacker.state.abandoned || target.state.abandoned) {
            return undefined;
        }

        const interaction = interactionByPlayer.get(attackerId);
        if (!interaction || !interaction.canAct || attacker.state.actionLeft <= 0) {
            return undefined;
        }

        if (!areCardinallyAdjacent(attacker.state.position, target.state.position)) {
            return undefined;
        }

        interactionByPlayer.set(attackerId, { ...interaction, canAct: false });
        attacker.state.actionLeft = 0;
        snapshot.turn.phase = TurnPhase.Combat;
        snapshot.combatFeedback = undefined;
        snapshot.combat = {
            p1Id: attackerId,
            p2Id: targetId,
            initiatorId: attackerId,
            combatTurn: 1,
            remainingSeconds: COMBAT_TURN_DURATION_SECONDS,
            posture: {
                p1: CombatPosture.None,
                p2: CombatPosture.None,
            },
            choices: {
                p1Submitted: false,
                p2Submitted: false,
            },
        };
        sessionState.combatAnimationFreezeSeconds = 0;
        return snapshot;
    }

    chooseCombatPosture(partyId: string, playerId: string, posture: CombatPosture): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot } = sessionState;

        if (
            snapshot.state !== SessionState.Started
            || snapshot.turn.phase !== TurnPhase.Combat
            || !snapshot.combat
            || snapshot.combat.result
            || sessionState.combatAnimationFreezeSeconds > 0
        ) {
            return undefined;
        }

        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player || player.state.abandoned) {
            return undefined;
        }

        if (snapshot.combat.p1Id === playerId) {
            if (snapshot.combat.choices.p1Submitted) return snapshot;
            snapshot.combat.posture.p1 = posture;
            snapshot.combat.choices.p1Submitted = true;
            return this.shouldResolveCombatRound(snapshot) ? this.resolveCombatRound(sessionState) : snapshot;
        }

        if (snapshot.combat.p2Id === playerId) {
            if (snapshot.combat.choices.p2Submitted) return snapshot;
            snapshot.combat.posture.p2 = posture;
            snapshot.combat.choices.p2Submitted = true;
            return this.shouldResolveCombatRound(snapshot) ? this.resolveCombatRound(sessionState) : snapshot;
        }

        return undefined;
    }

    setInteractionAvailability(partyId: string, playerId: string, canMove: boolean, canAct: boolean): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot, interactionByPlayer } = sessionState;

        const currentPlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        if (currentPlayerId !== playerId) {
            return undefined;
        }

        interactionByPlayer.set(playerId, { canMove, canAct });
        const currentPlayer = snapshot.players.find((player) => player.attributes.id === playerId);
        if (currentPlayer) {
            currentPlayer.state.movementLeft = canMove ? currentPlayer.state.movementLeft : 0;
            currentPlayer.state.actionLeft = canAct ? currentPlayer.state.actionLeft : 0;
        }
        if (snapshot.state === SessionState.Started && snapshot.turn.phase === TurnPhase.Turn && !canMove && !canAct) {
            return this.advanceToNextPlayer(snapshot);
        }

        return snapshot;
    }

    canCurrentPlayerInteract(partyId: string, playerId: string): boolean {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return false;
        const { snapshot, interactionByPlayer } = sessionState;

        if (snapshot.state !== SessionState.Started || snapshot.turn.phase !== TurnPhase.Turn) {
            return false;
        }

        const currentPlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        if (currentPlayerId !== playerId) return false;
        const interaction = interactionByPlayer.get(playerId);
        if (!interaction) return false;
        return interaction.canMove || interaction.canAct;
    }

    inspectAt(partyId: string, row: number, col: number): InspectInfo | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot, grid } = sessionState;

        const targetPlayer = snapshot.players.find(
            (player) => !player.state.abandoned && player.state.position.row === row && player.state.position.col === col,
        );
        if (targetPlayer) {
            return {
                kind: 'player',
                player: {
                    playerId: targetPlayer.attributes.id,
                    name: targetPlayer.attributes.name,
                    avatar: targetPlayer.attributes.avatar,
                },
            };
        }

        const tileType = getTileTypeAt(grid, row, col);
        const tileInfo = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
        if (!tileInfo) return undefined;

        return {
            kind: 'tile',
            tile: {
                row,
                col,
                movementCost: tileInfo.movementCost,
                effect: tileInfo.effect,
            },
        };
    }

    movePlayer(partyId: PartyId, playerId: PlayerId, newPosition: GridCoord, logger: Logger): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);

        if (!sessionState) return undefined;
        const { snapshot, grid } = sessionState;

        const player = snapshot.players.find((p) => p.attributes.id === playerId);
        if (!player) return undefined;
        if (player.state.position.row === newPosition.row && player.state.position.col === newPosition.col) {
            return undefined;
        }
        const isOccupiedByOtherPlayer = snapshot.players.some(
            (currentPlayer) =>
                currentPlayer.attributes.id !== playerId
                && !currentPlayer.state.abandoned
                && currentPlayer.state.position.row === newPosition.row
                && currentPlayer.state.position.col === newPosition.col,
        );
        if (isOccupiedByOtherPlayer || !isPassableTile(grid, newPosition.row, newPosition.col)) {
            return undefined;
        }

        if (snapshot.debugMode) {
            player.state.position = newPosition;
            return snapshot;
        }

        if (!isValidMove(player, newPosition, grid, logger)) return undefined;
        logger.log('isValidMove');
        player.state.position = newPosition;
        const tileType = getTileTypeAt(grid, newPosition.row, newPosition.col);
        const tileInfo = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
        if (tileInfo) player.state.movementLeft -= tileInfo.movementCost;
        return snapshot;
    }

    private advanceToNextPlayer(snapshot: PartySnapshot): PartySnapshot {
        const availablePlayers = this.getNonAbandonedPlayers(snapshot);
        if (availablePlayers.length <= 1) {
            return this.finishSession(snapshot, true);
        }

        const orderLength = snapshot.turn.order.length;
        if (orderLength === 0) {
            return this.finishSession(snapshot, true);
        }

        const sessionState = this.sessions.get(snapshot.id);
        for (let attempts = 0; attempts < orderLength; attempts++) {
            snapshot.turn.currentIndex = (snapshot.turn.currentIndex + 1) % orderLength;
            const nextPlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
            const nextPlayer = snapshot.players.find(
                (player) => player.attributes.id === nextPlayerId && !player.state.abandoned,
            );
            if (!nextPlayer) {
                continue;
            }

            snapshot.turn.phase = TurnPhase.PreTurn;
            snapshot.turn.preTurnRemainingSeconds = PRE_TURN_DURATION_SECONDS;
            snapshot.turn.turnRemainingSeconds = TURN_DURATION_SECONDS;
            snapshot.combat = undefined;

            snapshot.players.forEach((player) => {
                player.state.active = false;
                if (!player.state.abandoned) {
                    player.state.movementLeft = player.attributes.stats.speed;
                    player.state.actionLeft = 1;
                }
            });

            nextPlayer.state.active = true;
            nextPlayer.state.movementLeft = nextPlayer.attributes.stats.speed;
            nextPlayer.state.actionLeft = 1;
            if (sessionState) {
                sessionState.interactionByPlayer.set(nextPlayerId, { canMove: true, canAct: true });
            }
            updateVisibleSpawns(snapshot);
            return snapshot;
        }

        return this.finishSession(snapshot);
    }

    private getNonAbandonedPlayers(snapshot: PartySnapshot): PartyPlayer[] {
        return snapshot.players.filter((player) => !player.state.abandoned);
    }

    private shouldResolveCombatRound(snapshot: PartySnapshot): boolean {
        return !!snapshot.combat?.choices.p1Submitted && !!snapshot.combat?.choices.p2Submitted;
    }

    private resolveCombatRound(sessionState: SessionEntry): PartySnapshot | undefined {
        const { snapshot, grid } = sessionState;
        const combat = snapshot.combat;
        if (!combat) return snapshot;

        const p1 = snapshot.players.find((player) => player.attributes.id === combat.p1Id);
        const p2 = snapshot.players.find((player) => player.attributes.id === combat.p2Id);
        if (!p1 || !p2) return undefined;

        const round = resolveCombatRound({
            round: combat.combatTurn,
            p1,
            p2,
            posture: combat.posture,
            initiatorId: combat.initiatorId,
            debugMode: snapshot.debugMode,
            grid,
        });

        applyCombatRound(snapshot, round);
        combat.lastRound = round;

        const result = resolveCombatResult(round);
        if (result) {
            combat.result = result;
            applyCombatVictory(snapshot, result);
            this.setCombatFeedback(sessionState, combat.p1Id, combat.p2Id, result);
            applyKnockoutConsequences(snapshot, grid, getKnockedOutPlayerIds(round), isPassableTile);
            return this.completeCombat(snapshot);
        }

        combat.combatTurn++;
        combat.remainingSeconds = COMBAT_TURN_DURATION_SECONDS;
        combat.posture = {
            p1: CombatPosture.None,
            p2: CombatPosture.None,
        };
        combat.choices = {
            p1Submitted: false,
            p2Submitted: false,
        };
        sessionState.combatAnimationFreezeSeconds = COMBAT_ROUND_ANIMATION_FREEZE_SECONDS;
        return snapshot;
    }

    private completeCombat(snapshot: PartySnapshot): PartySnapshot {
        const winnerId = snapshot.combat?.result?.winnerId;
        const activePlayerId = snapshot.turn.order[snapshot.turn.currentIndex];

        if (this.getNonAbandonedPlayers(snapshot).length <= 1) {
            return this.finishSession(snapshot, true);
        }

        if (this.hasReachedVictoryThreshold(snapshot)) {
            return this.finishSession(snapshot);
        }

        if (winnerId && winnerId === activePlayerId) {
            snapshot.turn.phase = TurnPhase.Turn;
            snapshot.combat = undefined;
            updateVisibleSpawns(snapshot);
            return snapshot;
        }

        return this.advanceToNextPlayer(snapshot);
    }

    private finishSession(snapshot: PartySnapshot, endedWithoutWinner: boolean = false): PartySnapshot {
        snapshot.state = SessionState.Finished;
        snapshot.endedWithoutWinner = endedWithoutWinner;
        snapshot.turn.phase = TurnPhase.Ended;
        snapshot.turn.preTurnRemainingSeconds = 0;
        snapshot.turn.turnRemainingSeconds = 0;
        snapshot.combat = undefined;
        snapshot.players.forEach((player) => {
            player.state.active = false;
            player.state.movementLeft = 0;
            player.state.actionLeft = 0;
        });
        updateVisibleSpawns(snapshot);
        return snapshot;
    }

    private hasReachedVictoryThreshold(snapshot: PartySnapshot): boolean {
        return snapshot.players.some((player) => player.state.victories >= REQUIRED_VICTORIES_TO_WIN);
    }

    private getCombatOpponentId(combat: PartySnapshot['combat'], playerId: PlayerId): PlayerId | null {
        if (!combat) return null;
        if (combat.p1Id === playerId) return combat.p2Id;
        if (combat.p2Id === playerId) return combat.p1Id;
        return null;
    }

    private setCombatFeedback(sessionState: SessionEntry, p1Id: PlayerId, p2Id: PlayerId, result: CombatFeedback['result']): void {
        sessionState.combatFeedbackCounter++;
        sessionState.snapshot.combatFeedback = {
            id: sessionState.combatFeedbackCounter,
            p1Id,
            p2Id,
            result,
        };
    }
}
