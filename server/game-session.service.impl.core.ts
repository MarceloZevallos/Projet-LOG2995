import { GridCoord } from '@common/game';
import {
    CombatFeedback,
    CombatPosture,
    CombatRoundResult,
    GameMode,
    PartyPlayer,
    PartySnapshot,
    PlayerId,
    SessionState,
    TurnPhase,
} from '@common/party';
import type { Logger } from '@nestjs/common';
import {
    applyCombatRound,
    applyCombatVictory,
    applyKnockoutConsequences,
    getKnockedOutPlayerIds,
    resolveCombatResult,
    resolveCombatRound,
} from './combat-engine.service';
import { SessionEntry } from './game-session.types';
import {
    calculateVisitedTilesPercentage,
    COMBAT_ROUND_ANIMATION_FREEZE_SECONDS,
    COMBAT_TURN_DURATION_SECONDS,
    isPassableTile,
    PRE_TURN_DURATION_SECONDS,
    REQUIRED_VICTORIES_TO_WIN,
    TURN_DURATION_SECONDS,
    updateVisibleSpawns,
} from './game-session.utils';
import { VirtualPlayerEngine } from './virtual-player-engine';

const CLIENT_ONE_SHOT_ANIMATION_DURATION_MS = 1400;
const CLIENT_ROUND_ANIMATION_LOAD_BUFFER_MS = 100;
const MILLISECONDS_PER_SECOND = 1000;
const PERCENT_SCALE = 100;
const ROUNDING_DECIMAL_FACTOR = 10;

export abstract class GameSessionServiceCore {
    protected readonly sessions = new Map<string, SessionEntry>();

    protected readonly virtualPlayerEngine = new VirtualPlayerEngine({
        advanceToNextPlayer: (snapshot) => this.advanceToNextPlayer(snapshot),
        executeBuff: (partyId, playerId, sanctuaryPos) => this.executeVirtualBuff(partyId, playerId, sanctuaryPos),
        executeAttack: (partyId, attackerId, targetId) => this.executeAttack(partyId, attackerId, targetId),
        movePlayer: (partyId, playerId, newPosition, isTeleporting, logger) =>
            this.movePlayer(partyId, playerId, newPosition, isTeleporting, logger),
        reverseDoor: (partyId, playerId, cellPos) => this.executeVirtualDoorToggle(partyId, playerId, cellPos),
        resolveCombatRound: (sessionState) => this.resolveCombatRound(sessionState),
    });

    protected abstract executeAttack(partyId: string, attackerId: string, targetId: string): PartySnapshot | undefined;

    protected abstract movePlayer(
        partyId: string,
        playerId: string,
        newPosition: GridCoord,
        isTeleporting?: boolean,
        logger?: Logger,
    ): PartySnapshot | undefined;

    protected advanceToNextPlayer(snapshot: PartySnapshot): PartySnapshot {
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
                sessionState.combatAnimationFreezeSeconds = 0;
                sessionState.pendingCombatRoundAnimationPlayers.clear();
                sessionState.pendingVirtualCombatDelayByPlayer.clear();
                this.resetVirtualTurnState(sessionState);
            }
            updateVisibleSpawns(snapshot);
            return snapshot;
        }

        return this.finishSession(snapshot);
    }

    protected getNonAbandonedPlayers(snapshot: PartySnapshot): PartyPlayer[] {
        return snapshot.players.filter((player) => !player.state.abandoned);
    }

    protected shouldResolveCombatRound(snapshot: PartySnapshot): boolean {
        return !!snapshot.combat?.choices.p1Submitted && !!snapshot.combat?.choices.p2Submitted;
    }

    protected resolveCombatRound(sessionState: SessionEntry): PartySnapshot | undefined {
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
            const knockedOutPlayerIds = getKnockedOutPlayerIds(round);
            applyKnockoutConsequences(snapshot, grid, knockedOutPlayerIds, isPassableTile);
            for (const knockedOutPlayerId of knockedOutPlayerIds) {
                const knockedOutPlayer = snapshot.players.find((player) => player.attributes.id === knockedOutPlayerId);
                if (!knockedOutPlayer) continue;
                this.markTileVisited(sessionState, knockedOutPlayerId, knockedOutPlayer.state.position);
            }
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
        sessionState.combatAnimationFreezeSeconds = this.getCombatRoundAnimationFreezeSeconds(round);
        sessionState.pendingCombatRoundAnimationPlayers = new Set<PlayerId>([combat.p1Id, combat.p2Id]);
        sessionState.pendingVirtualCombatDelayByPlayer.clear();
        return snapshot;
    }

    protected completeCombat(snapshot: PartySnapshot): PartySnapshot {
        const sessionState = this.sessions.get(snapshot.id);
        if (this.getNonAbandonedPlayers(snapshot).length <= 1) {
            return this.finishSession(snapshot, true);
        }

        // The kill-victory threshold only applies in Classic mode.
        // In CTF, only flag-capture flow is allowed to end the match.
        if (snapshot.mode !== GameMode.Ctf && this.hasReachedVictoryThreshold(snapshot)) {
            return this.finishSession(snapshot);
        }

        snapshot.combat = undefined;
        if (sessionState) {
            sessionState.pendingVirtualCombatDelayByPlayer.clear();
        }
        return this.advanceToNextPlayer(snapshot);
    }

    protected finishSession(snapshot: PartySnapshot, endedWithoutWinner: boolean = false): PartySnapshot {
        const sessionState = this.sessions.get(snapshot.id);
        snapshot.state = SessionState.Finished;
        snapshot.endedWithoutWinner = endedWithoutWinner;
        snapshot.turn.phase = TurnPhase.Ended;
        snapshot.turn.preTurnRemainingSeconds = 0;
        snapshot.turn.turnRemainingSeconds = 0;
        snapshot.combat = undefined;
        if (sessionState) {
            sessionState.combatAnimationFreezeSeconds = 0;
            sessionState.pendingCombatRoundAnimationPlayers.clear();
            sessionState.pendingVirtualCombatDelayByPlayer.clear();
            this.resetVirtualTurnState(sessionState);
        }
        snapshot.players.forEach((player) => {
            player.state.active = false;
            player.state.movementLeft = 0;
            player.state.actionLeft = 0;
        });
        updateVisibleSpawns(snapshot);
        return snapshot;
    }

    protected shouldAutoEndTurn(player: PartyPlayer): boolean {
        return !player.state.abandoned && player.state.movementLeft <= 0 && player.state.actionLeft <= 0;
    }

    protected isCurrentPlayerTurn(snapshot: PartySnapshot, playerId: PlayerId): boolean {
        if (snapshot.state !== SessionState.Started || snapshot.turn.phase !== TurnPhase.Turn) {
            return false;
        }

        return snapshot.turn.order[snapshot.turn.currentIndex] === playerId;
    }

    protected getCombatOpponentId(combat: PartySnapshot['combat'], playerId: PlayerId): PlayerId | null {
        if (!combat) return null;
        if (combat.p1Id === playerId) return combat.p2Id;
        if (combat.p2Id === playerId) return combat.p1Id;
        return null;
    }

    protected setCombatFeedback(sessionState: SessionEntry, p1Id: PlayerId, p2Id: PlayerId, result: CombatFeedback['result']): void {
        sessionState.combatFeedbackCounter++;
        sessionState.snapshot.combatFeedback = {
            id: sessionState.combatFeedbackCounter,
            p1Id,
            p2Id,
            result,
        };
    }

    protected isCombatRoundAnimationPending(sessionState: SessionEntry): boolean {
        return sessionState.pendingCombatRoundAnimationPlayers.size > 0 && sessionState.combatAnimationFreezeSeconds > 0;
    }

    protected getCombatRoundAnimationFreezeSeconds(round: CombatRoundResult): number {
        let animationDurationMs = CLIENT_ROUND_ANIMATION_LOAD_BUFFER_MS;

        if (this.isSingleExchangeRound(round)) {
            animationDurationMs += CLIENT_ONE_SHOT_ANIMATION_DURATION_MS * 2;
        } else {
            animationDurationMs += CLIENT_ONE_SHOT_ANIMATION_DURATION_MS;
            if (round.p1.damageDealt > 0) {
                animationDurationMs += CLIENT_ONE_SHOT_ANIMATION_DURATION_MS;
            }

            animationDurationMs += CLIENT_ONE_SHOT_ANIMATION_DURATION_MS;
            if (round.p2.damageDealt > 0) {
                animationDurationMs += CLIENT_ONE_SHOT_ANIMATION_DURATION_MS;
            }
        }

        return Math.max(
            COMBAT_ROUND_ANIMATION_FREEZE_SECONDS,
            Math.ceil(animationDurationMs / MILLISECONDS_PER_SECOND),
        );
    }

    protected markTileVisited(sessionState: SessionEntry, playerId: PlayerId, position: GridCoord): void {
        const player = sessionState.snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player) return;

        const visitedTiles = sessionState.visitedTilesByPlayer.get(playerId) ?? new Set<string>();
        visitedTiles.add(this.coordKey(position));
        sessionState.visitedTilesByPlayer.set(playerId, visitedTiles);
        player.state.visitedTilesCount = visitedTiles.size;
        player.state.visitedTilesPercentage = calculateVisitedTilesPercentage(visitedTiles.size, sessionState.totalVisitableTiles);
    }

    protected markDoorManipulated(sessionState: SessionEntry, position: GridCoord): void {
        sessionState.manipulatedDoorTiles.add(this.coordKey(position));
        this.queueTileUpdate(sessionState, position);
    }

    protected markSanctuaryUsed(sessionState: SessionEntry, position: GridCoord): void {
        sessionState.usedSanctuaries.add(this.coordKey(position));
    }

    protected markFlagHolder(sessionState: SessionEntry, playerId: PlayerId): void {
        sessionState.flagHolderPlayerIds.add(playerId);
    }

    drainPendingTileUpdates(partyId: string): GridCoord[] {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) {
            return [];
        }

        const pending = sessionState.pendingTileUpdates ?? [];
        sessionState.pendingTileUpdates = [];
        return pending.map((pos) => ({ ...pos }));
    }

    protected isVirtualPlayer(player: PartyPlayer | undefined): boolean {
        return !!player && (Boolean(player.attributes.isVirtual) || player.attributes.id.startsWith('jv-'));
    }

    protected executeVirtualBuff(partyId: string, playerId: PlayerId, sanctuaryPos: GridCoord): PartySnapshot | undefined {
        void partyId;
        void playerId;
        void sanctuaryPos;
        return undefined;
    }

    protected executeVirtualDoorToggle(partyId: string, playerId: PlayerId, cellPos: GridCoord): PartySnapshot | undefined {
        void partyId;
        void playerId;
        void cellPos;
        return undefined;
    }

    protected resetVirtualTurnState(sessionState: SessionEntry): void {
        sessionState.pendingVirtualTurnPlayerId = null;
        sessionState.pendingVirtualTurnDelaySeconds = null;
    }

    private queueTileUpdate(sessionState: SessionEntry, position: GridCoord): void {
        const pending = sessionState.pendingTileUpdates ?? [];
        pending.push({ ...position });
        sessionState.pendingTileUpdates = pending;
    }

    protected coordKey(coord: GridCoord): string {
        return `${coord.row}:${coord.col}`;
    }

    protected calculatePercentage(value: number, total: number): number {
        if (total <= 0) return 0;
        return Math.round((value / total) * PERCENT_SCALE * ROUNDING_DECIMAL_FACTOR) / ROUNDING_DECIMAL_FACTOR;
    }

    private hasReachedVictoryThreshold(snapshot: PartySnapshot): boolean {
        return snapshot.players.some((player) => player.state.victories >= REQUIRED_VICTORIES_TO_WIN);
    }

    private isSingleExchangeRound(round: CombatRoundResult): boolean {
        return (
            round.p1.posture === CombatPosture.Offensive && round.p2.posture === CombatPosture.Defensive
        ) || (
            round.p1.posture === CombatPosture.Defensive && round.p2.posture === CombatPosture.Offensive
        );
    }
}
