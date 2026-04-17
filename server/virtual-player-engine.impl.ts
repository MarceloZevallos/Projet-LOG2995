import { GridCoord } from '@common/game';
import { CombatPosture, GameMode, PartyPlayer, PartySnapshot, PlayerId, TurnPhase } from '@common/party';
import { VirtualPlayerProfile } from '@common/player';
import { Logger } from '@nestjs/common';
import { areCardinallyAdjacent } from './app/session/combat-engine.service';
import {
    ReachablePathingState,
    SessionEntry,
    VirtualPlayerStuckState,
    VirtualRouteCommitmentState,
    VirtualSubgoalKind,
    VirtualSubgoalState,
} from './app/session/game-session.types';
import { getTileTypeAt, isPassableTile, TILE_DOOR_CLOSED_ID } from './app/session/game-session.utils';
import {
    getAdjacentBeneficialSanctuaryAnchors,
    getAdjacentClosedDoorTargets,
    getClosedDoorApproachTargets,
} from './app/session/virtual-player-engine.environment.helpers';
import {
    buildPathToDestination,
    getAdjacentOpponents,
    getBeneficialObjectTargets,
    getEnemyFlagHolder,
    getOpponents,
    getReachableDestinations,
    getReachablePathing,
    getVirtualProfile,
    isVirtualPlayer,
    resolveGuardedSpawnTarget,
    selectAggressiveDestination,
    selectDefensiveDestination,
    selectDestinationTowardTargets,
    selectExplorationDestination,
} from './app/session/virtual-player-engine.helpers';
import {
    CARDINAL_DIRECTIONS,
    getStepDistanceMapToTargetPositions,
    parseCoordKey,
    PathPlanningOptions,
} from './app/session/virtual-player-pathing.utils';

interface VirtualPlayerEngineCallbacks {
    advanceToNextPlayer(snapshot: PartySnapshot): PartySnapshot;
    executeBuff(partyId: string, playerId: string, sanctuaryPos: GridCoord): PartySnapshot | undefined;
    executeAttack(partyId: string, attackerId: string, targetId: string): PartySnapshot | undefined;
    movePlayer(partyId: string, playerId: string, newPosition: GridCoord, isTeleporting: boolean, logger?: Logger): PartySnapshot | undefined;
    reverseDoor(partyId: string, playerId: string, cellPos: GridCoord): PartySnapshot | undefined;
    resolveCombatRound(sessionState: SessionEntry): PartySnapshot | undefined;
}

const MIN_VIRTUAL_ACTION_DELAY_SECONDS = 1;
const MAX_VIRTUAL_ACTION_DELAY_SECONDS = 3;
const NO_OP_LOGGER = { log: () => undefined } as unknown as Logger;
const STUCK_SAME_TILE_TURNS_THRESHOLD = 2;
const STUCK_OSCILLATION_THRESHOLD = 2;
const STUCK_BLOCKED_TILE_THRESHOLD = 2;
const STUCK_BLOCKING_UNIT_THRESHOLD = 2;
const RECOVERY_TURN_BUDGET = 2;
const RECOVERY_OBJECTIVE_KEY = 'recovery:reroute';
const WEAK_STEP_SCORE_MARGIN = 4;
const REACHABLE_PROGRESS_WEIGHT = 5;
const REACHABLE_TERRAIN_WEIGHT = 1.25;
const REACHABLE_DANGER_ADJACENT_WEIGHT = 3;
const REACHABLE_DANGER_NEAR_WEIGHT = 1;
const REACHABLE_CONGESTION_ADJACENT_WEIGHT = 2;
const REACHABLE_CONGESTION_NEAR_WEIGHT = 1;
const REACHABLE_TACTICAL_DOOR_WEIGHT = 2;
const REACHABLE_TACTICAL_SANCTUARY_WEIGHT = 2.5;
const REACHABLE_TACTICAL_CHOKE_WEIGHT = 1.5;
const REACHABLE_TACTICAL_FLAG_LANE_WEIGHT = 4;
const REACHABLE_TACTICAL_ESCORT_WEIGHT = 1.5;
const REACHABLE_OSCILLATION_BACKTRACK_PENALTY = 4;
const REACHABLE_OSCILLATION_RECENT_PENALTY = 2.5;
const REACHABLE_OSCILLATION_BLOCKED_TILE_PENALTY = 2.5;
const REACHABLE_OSCILLATION_LAST_TILE_PENALTY = 1;
const REACHABLE_COMPONENT_CLAMP = 3;
const CONGESTION_ALLY_ADJACENT_WEIGHT = 0.9;
const CONGESTION_ALLY_NEAR_WEIGHT = 0.45;
const CONGESTION_RESERVED_TILE_WEIGHT = 1.2;
const CONGESTION_RESERVED_NEAR_WEIGHT = 0.6;
const CONGESTION_RECENT_OCCUPANCY_WEIGHT = 0.8;
const CONGESTION_CORRIDOR_PRESSURE_WEIGHT = 0.7;
const CONGESTION_MAX_TILE_COST = 3.5;
const CONGESTION_PROGRESSION_RELIEF = 1.25;
const LOCAL_BLOCKAGE_MAX_OBJECTIVE_REGRESSION = 1;
const LOCAL_BLOCKAGE_MIN_MOBILITY_GAIN = 1;
const LOCAL_BLOCKAGE_HOLD_INTERCEPT_DISTANCE = 1;
const TACTICAL_FALLBACK_MIN_TACTICAL_SCORE = 1.5;
const TACTICAL_FALLBACK_MIN_TOTAL_SCORE = -2;
const SUBGOAL_DEFAULT_TURNS = 2;
const SUBGOAL_SHORT_TURNS = 1;
const ROUTE_COMMITMENT_TURNS = 2;
const RECENT_POSITION_MEMORY = 4;
const ANTI_OSCILLATION_RECENT_WEIGHT = 1.1;
const ANTI_OSCILLATION_COMMITMENT_BREAK_PENALTY = 2.5;
const FFA_TARGET_DISTANCE_WEIGHT_AGGRESSIVE = 4;
const FFA_TARGET_DISTANCE_WEIGHT_DEFENSIVE = 2;
const FFA_TARGET_WEAKNESS_WEIGHT_AGGRESSIVE = 3.5;
const FFA_TARGET_WEAKNESS_WEIGHT_DEFENSIVE = 2;
const FFA_TARGET_CONGESTION_WEIGHT_AGGRESSIVE = 2.5;
const FFA_TARGET_CONGESTION_WEIGHT_DEFENSIVE = 3.5;
const FFA_TARGET_EXPOSURE_WEIGHT_AGGRESSIVE = 2;
const FFA_TARGET_EXPOSURE_WEIGHT_DEFENSIVE = 3.5;
const FFA_BAD_CHASE_THRESHOLD_AGGRESSIVE = -1;
const FFA_BAD_CHASE_THRESHOLD_DEFENSIVE = 1;
const FFA_DISTANCE_FALLBACK = 12;
const FFA_NEIGHBOR_CONGESTION_WEIGHT = 0.25;
const FFA_EXPOSURE_NEAR_WEIGHT = 0.5;
const CONGESTION_OBJECTIVE_RELIEF_STEP = 0.75;
const CONGESTION_STUCK_TILE_WEIGHT = 0.5;
const CONGESTION_OSCILLATION_WEIGHT = 0.25;
const CONGESTION_RECENT_POSITION_WEIGHT = 0.5;
const CONGESTION_INTENDED_TILE_WEIGHT = 0.75;
const CONGESTION_INTENDED_NEAR_WEIGHT = 0.25;
const CORRIDOR_EXIT_BASELINE = 3;
const CORRIDOR_EXIT_MAX = 2;
const CORRIDOR_EXIT_DIVISOR = 2;
const CORRIDOR_ADJACENT_ALLY_WEIGHT = 0.25;
const TRAFFIC_PRIORITY_CRITICAL_DISTANCE_BASE = 3;
const TRAFFIC_PRIORITY_CRITICAL_WEIGHT = 0.85;
const TRAFFIC_PRIORITY_STANDARD_WEIGHT = 0.4;
const DEFENSIVE_RISK_MULTIPLIER = 1.2;
const ANTI_OSCILLATION_RECENCY_WEIGHT = 0.25;

enum VirtualMoveRole {
    FlagCarrierReturn = 'flag-carrier-return',
    InterceptEnemyCarrier = 'intercept-enemy-carrier',
    EscortOwnCarrier = 'escort-own-carrier',
    BaseDefender = 'base-defender',
    GeneralAttacker = 'general-attacker',
    Roamer = 'roamer',
}

const CTF_PRIORITY_BY_ROLE: Record<VirtualMoveRole, number> = {
    [VirtualMoveRole.FlagCarrierReturn]: 500,
    [VirtualMoveRole.InterceptEnemyCarrier]: 400,
    [VirtualMoveRole.EscortOwnCarrier]: 300,
    [VirtualMoveRole.BaseDefender]: 200,
    [VirtualMoveRole.GeneralAttacker]: 120,
    [VirtualMoveRole.Roamer]: 100,
};
const FFA_PRIORITY_BY_ROLE: Record<VirtualMoveRole, number> = {
    [VirtualMoveRole.FlagCarrierReturn]: 0,
    [VirtualMoveRole.InterceptEnemyCarrier]: 0,
    [VirtualMoveRole.EscortOwnCarrier]: 0,
    [VirtualMoveRole.BaseDefender]: 0,
    [VirtualMoveRole.GeneralAttacker]: 120,
    [VirtualMoveRole.Roamer]: 100,
};

type ReachableFallbackReason = 'blocked-step' | 'weak-path' | 'recovery';
type LocalBlockageAction = 'none' | 'sidestep' | 'yield' | 'hold';

interface StuckOutcomeContext {
    objectiveKey: string | null;
    startPosition: GridCoord;
    startActionLeft: number;
}

interface ReachableFallbackContext {
    objectiveKey: string;
    objectiveTarget: GridCoord | null;
    objectiveTargetPlayerId?: PlayerId;
    reason: ReachableFallbackReason;
    planningOptions?: PathPlanningOptions;
}

interface ReachableTileScore {
    coord: GridCoord;
    totalScore: number;
    progressScore: number;
    terrainScore: number;
    congestionScore: number;
    trafficPriorityScore: number;
    dangerScore: number;
    tacticalScore: number;
    antiOscillationPenalty: number;
    travelCost: number;
}

interface VirtualMoveIntent {
    playerId: PlayerId;
    role: VirtualMoveRole;
    priority: number;
    objectiveTarget: GridCoord | null;
    objectiveTargetPlayerId?: PlayerId;
    primaryStep: GridCoord | null;
    secondaryStep: GridCoord | null;
    holdAllowed: boolean;
}

interface ReservationResolution {
    intentsByPlayerId: Map<PlayerId, VirtualMoveIntent>;
    reservedStepByPlayerId: Map<PlayerId, GridCoord>;
    holdPlayerIds: Set<PlayerId>;
    reservedTileKeys: Set<string>;
}

interface LocalBlockageResolution {
    action: LocalBlockageAction;
    step?: GridCoord;
}

interface FfaTargetEvaluation {
    target: PartyPlayer;
    utility: number;
    congestion: number;
    exposure: number;
}

interface IntentDestinationContext {
    sessionState: SessionEntry;
    player: PartyPlayer;
    profile: VirtualPlayerProfile;
    role: VirtualMoveRole;
    objectiveTarget: GridCoord | null;
    objectiveTargetPlayerId?: PlayerId;
    reachablePathing: ReachablePathingState;
    planningOptions: PathPlanningOptions;
}

interface FinishVirtualTurnContext {
    playerId: PlayerId;
    destination: GridCoord | null;
    reachablePathing: ReachablePathingState;
    objectiveKey: string;
    prioritizedAttackTargetId?: PlayerId;
}

interface MoveAttemptContext {
    reservationResolution: ReservationResolution;
    reservedStep: GridCoord | null;
    startPlayer: PartyPlayer;
    startPosition: GridCoord | null;
    startActionLeft: number;
    fallbackContext: ReachableFallbackContext;
    nextStep: GridCoord | null;
}

interface PlannedStepResolution {
    plannedStep: GridCoord | null;
    fallbackSnapshot?: PartySnapshot;
}

interface DefaultTurnDestinationPlan {
    subgoalDestination: GridCoord | null;
    committedDestination: GridCoord | null;
    destination: GridCoord | null;
}

export class VirtualPlayerEngine {
    constructor(private readonly callbacks: VirtualPlayerEngineCallbacks) {}

    handleTurnTick(sessionState: SessionEntry): PartySnapshot | null {
        const { snapshot } = sessionState;
        const activePlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        const activePlayer = snapshot.players.find((player) => player.attributes.id === activePlayerId);
        if (!activePlayer || activePlayer.state.abandoned || !isVirtualPlayer(activePlayer)) {
            this.resetVirtualTurnState(sessionState);
            return null;
        }

        if (sessionState.pendingVirtualTurnPlayerId !== activePlayerId) {
            sessionState.pendingVirtualTurnPlayerId = activePlayerId;
            sessionState.pendingVirtualTurnDelaySeconds = this.rollVirtualDelaySeconds();
        }

        sessionState.pendingVirtualTurnDelaySeconds = Math.max(0, (sessionState.pendingVirtualTurnDelaySeconds ?? 0) - 1);
        if ((sessionState.pendingVirtualTurnDelaySeconds ?? 0) > 0) {
            return null;
        }

        const updatedSnapshot = this.executeVirtualTurn(sessionState, activePlayer);
        const isStillActiveTurn = updatedSnapshot.turn.phase === TurnPhase.Turn
            && updatedSnapshot.turn.order[updatedSnapshot.turn.currentIndex] === activePlayerId;

        if (!isStillActiveTurn) {
            this.resetVirtualTurnState(sessionState);
        } else {
            sessionState.pendingVirtualTurnDelaySeconds = 0;
        }

        return updatedSnapshot;
    }

    handleCombatTick(sessionState: SessionEntry): PartySnapshot | null {
        const { snapshot } = sessionState;
        const combat = snapshot.combat;
        if (!combat || combat.result) {
            sessionState.pendingVirtualCombatDelayByPlayer.clear();
            return null;
        }

        let hasSubmittedChoice = false;
        for (const playerId of [combat.p1Id, combat.p2Id]) {
            const player = snapshot.players.find((candidate) => candidate.attributes.id === playerId);
            if (!player || player.state.abandoned || !isVirtualPlayer(player) || this.hasCombatChoice(combat, playerId)) {
                sessionState.pendingVirtualCombatDelayByPlayer.delete(playerId);
                continue;
            }

            const nextDelay = (sessionState.pendingVirtualCombatDelayByPlayer.get(playerId) ?? this.rollVirtualDelaySeconds()) - 1;
            if (nextDelay > 0) {
                sessionState.pendingVirtualCombatDelayByPlayer.set(playerId, nextDelay);
                continue;
            }

            sessionState.pendingVirtualCombatDelayByPlayer.delete(playerId);
            this.applyVirtualCombatChoice(combat, playerId, getVirtualProfile(player));
            hasSubmittedChoice = true;
        }

        if (!hasSubmittedChoice) {
            return null;
        }

        return this.shouldResolveCombatRound(snapshot) ? this.callbacks.resolveCombatRound(sessionState) ?? snapshot : snapshot;
    }

    private shouldResolveCombatRound(snapshot: PartySnapshot): boolean {
        return !!snapshot.combat?.choices.p1Submitted && !!snapshot.combat?.choices.p2Submitted;
    }

    private executeVirtualTurn(sessionState: SessionEntry, player: PartyPlayer): PartySnapshot {
        const profile = getVirtualProfile(player);
        const reachablePathing = getReachablePathing(sessionState, player);
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, player.attributes.id);
        const activeSubgoal = this.getActiveSubgoal(sessionState, player);
        const environmentAction = this.tryUseEnvironmentAction(sessionState, player, profile);
        if (environmentAction) {
            return environmentAction;
        }

        if (stuckState.recoveryTurnsRemaining > 0) {
            return this.executeRecoveryTurn(sessionState, player, reachablePathing);
        }

        const ctfTurn = sessionState.snapshot.mode === GameMode.Ctf
            ? this.executeCtfVirtualTurn(sessionState, player, profile, reachablePathing, activeSubgoal)
            : null;
        if (ctfTurn) {
            return ctfTurn;
        }

        return this.executeDefaultVirtualTurn(sessionState, player, profile, reachablePathing, activeSubgoal);
    }

    private tryUseEnvironmentAction(
        sessionState: SessionEntry,
        player: PartyPlayer,
        profile: VirtualPlayerProfile,
    ): PartySnapshot | null {
        if (player.state.actionLeft <= 0) {
            return null;
        }

        const sanctuaryTargets = getAdjacentBeneficialSanctuaryAnchors(sessionState.snapshot, player, profile);
        for (const sanctuaryPos of sanctuaryTargets) {
            const buffSnapshot = this.callbacks.executeBuff(sessionState.snapshot.id, player.attributes.id, sanctuaryPos);
            if (buffSnapshot) {
                this.resetObjectiveTracking(sessionState, player.attributes.id);
                return buffSnapshot;
            }
        }

        const closedDoorTargets = getAdjacentClosedDoorTargets(sessionState, player);
        for (const doorPos of closedDoorTargets) {
            const doorSnapshot = this.callbacks.reverseDoor(sessionState.snapshot.id, player.attributes.id, doorPos);
            if (doorSnapshot) {
                this.resetObjectiveTracking(sessionState, player.attributes.id);
                return doorSnapshot;
            }
        }

        return null;
    }

    private executeDefaultVirtualTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        profile: VirtualPlayerProfile,
        reachablePathing: ReachablePathingState,
        activeSubgoal: VirtualSubgoalState | null,
    ): PartySnapshot {
        const { snapshot } = sessionState;
        const playerId = player.attributes.id;
        const planningOptions = this.buildDynamicPlanningOptions(sessionState, player);

        const immediateAttackSnapshot = this.tryImmediateAggressiveAttack(sessionState, player, profile);
        if (immediateAttackSnapshot) {
            return immediateAttackSnapshot;
        }

        const destinationPlan = this.buildDefaultTurnDestinationPlan(
            sessionState,
            player,
            profile,
            reachablePathing,
            activeSubgoal,
            planningOptions,
        );
        if (activeSubgoal && !destinationPlan.destination) {
            this.clearSubgoal(sessionState, player.attributes.id);
        }

        if (!destinationPlan.destination) {
            return this.resolveDefaultTurnWithoutDestination(
                sessionState,
                player,
                reachablePathing,
                planningOptions,
            );
        }

        const destinationObjectiveKey = this.resolveDefaultDestinationObjectiveKey(
            snapshot.mode,
            destinationPlan.destination,
            activeSubgoal,
            destinationPlan,
        );
        return this.moveVirtualPlayerAlongPath(
            sessionState,
            playerId,
            destinationPlan.destination,
            reachablePathing,
            destinationObjectiveKey,
        );
    }

    private tryImmediateAggressiveAttack(
        sessionState: SessionEntry,
        player: PartyPlayer,
        profile: VirtualPlayerProfile,
    ): PartySnapshot | null {
        if (profile !== 'aggressive' || player.state.actionLeft <= 0) {
            return null;
        }

        const immediateAttack = this.tryAttackAdjacentOpponent(sessionState.snapshot, player);
        if (!immediateAttack) {
            return null;
        }

        this.resetObjectiveTracking(sessionState, player.attributes.id);
        return immediateAttack;
    }

    private buildDefaultTurnDestinationPlan(
        sessionState: SessionEntry,
        player: PartyPlayer,
        profile: VirtualPlayerProfile,
        reachablePathing: ReachablePathingState,
        activeSubgoal: VirtualSubgoalState | null,
        planningOptions: PathPlanningOptions,
    ): DefaultTurnDestinationPlan {
        const subgoalDestination = activeSubgoal
            ? this.resolveSubgoalDestination(sessionState, player, reachablePathing, activeSubgoal, planningOptions)
            : null;
        const committedDestination = !subgoalDestination
            ? this.resolveCommittedDestination(sessionState, player, reachablePathing)
            : null;
        const ffaTargetEvaluation = sessionState.snapshot.mode !== GameMode.Ctf
            ? this.selectFfaTargetEvaluation(sessionState, player, planningOptions, profile)
            : null;
        const shouldReevaluateFfaChase = this.shouldReevaluateFfaChase(ffaTargetEvaluation, profile);
        const ffaAlternativeDestination = sessionState.snapshot.mode !== GameMode.Ctf && shouldReevaluateFfaChase
            ? this.selectFfaAlternativeDestination(sessionState, player, reachablePathing, planningOptions, profile)
            : null;

        if (ffaAlternativeDestination && !activeSubgoal) {
            this.setSubgoal(
                sessionState,
                player.attributes.id,
                {
                    kind: profile === 'defensive' ? 'ffa-reset' : 'ffa-flank',
                    objectiveKey: this.buildMovementObjectiveKey(
                        sessionState.snapshot.mode,
                        'subgoal:ffa',
                        ffaAlternativeDestination,
                    ),
                    target: ffaAlternativeDestination,
                    turnsRemaining: SUBGOAL_DEFAULT_TURNS,
                    createdAtTurn: this.getTurnCounter(sessionState.snapshot),
                },
            );
        }

        const strategicDestination = subgoalDestination
            ?? committedDestination
            ?? ffaAlternativeDestination
            ?? this.selectDefaultStrategicDestination(
                sessionState,
                player,
                profile,
                reachablePathing,
                planningOptions,
                ffaTargetEvaluation?.target,
            );
        const doorApproachDestination = strategicDestination
            ?? selectDestinationTowardTargets(
                sessionState,
                player,
                reachablePathing,
                getClosedDoorApproachTargets(sessionState),
                { allowOccupiedTargets: false, planningOptions },
            );
        const destination = doorApproachDestination
            ?? selectDestinationTowardTargets(
                sessionState,
                player,
                reachablePathing,
                getBeneficialObjectTargets(sessionState.snapshot, player, profile),
                { allowOccupiedTargets: false, planningOptions },
            );

        return {
            subgoalDestination,
            committedDestination,
            destination,
        };
    }

    private selectDefaultStrategicDestination(
        sessionState: SessionEntry,
        player: PartyPlayer,
        profile: VirtualPlayerProfile,
        reachablePathing: ReachablePathingState,
        planningOptions: PathPlanningOptions,
        prioritizedOpponent?: PartyPlayer,
    ): GridCoord | null {
        if (profile === 'defensive') {
            return selectDefensiveDestination(sessionState, player, reachablePathing, planningOptions);
        }

        return selectAggressiveDestination(
            sessionState,
            player,
            reachablePathing,
            prioritizedOpponent ? [prioritizedOpponent] : undefined,
            planningOptions,
        );
    }

    private resolveDefaultTurnWithoutDestination(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        planningOptions: PathPlanningOptions,
    ): PartySnapshot {
        const { snapshot } = sessionState;
        const playerId = player.attributes.id;

        const blockedAttack = this.tryAttackAdjacentOpponent(snapshot, player);
        if (blockedAttack) {
            this.resetObjectiveTracking(sessionState, playerId);
            return blockedAttack;
        }

        const weakFallbackTile = this.chooseBestReachableTile(
            sessionState,
            player,
            reachablePathing,
            {
                objectiveKey: this.buildIdleObjectiveKey(snapshot.mode),
                objectiveTarget: null,
                reason: 'weak-path',
                planningOptions,
            },
        );
        if (weakFallbackTile) {
            return this.moveVirtualPlayerAlongPath(
                sessionState,
                playerId,
                weakFallbackTile,
                reachablePathing,
                this.buildMovementObjectiveKey(snapshot.mode, 'weak-fallback', weakFallbackTile),
            );
        }

        const explorationDestination = selectExplorationDestination(player.state.position, reachablePathing);
        if (explorationDestination) {
            return this.moveVirtualPlayerAlongPath(
                sessionState,
                playerId,
                explorationDestination,
                reachablePathing,
                this.buildMovementObjectiveKey(snapshot.mode, 'explore', explorationDestination),
            );
        }

        const noPathObjective = this.buildIdleObjectiveKey(snapshot.mode);
        const advanceSnapshot = this.callbacks.advanceToNextPlayer(snapshot);
        this.recordOutcomeForObjective(
            sessionState,
            playerId,
            {
                objectiveKey: noPathObjective,
                startPosition: { ...player.state.position },
                startActionLeft: player.state.actionLeft,
            },
            advanceSnapshot,
        );
        return advanceSnapshot;
    }

    private resolveDefaultDestinationObjectiveKey(
        mode: GameMode,
        destination: GridCoord,
        activeSubgoal: VirtualSubgoalState | null,
        destinationPlan: DefaultTurnDestinationPlan,
    ): string {
        if (activeSubgoal && activeSubgoal.target && this.sameCoord(destination, activeSubgoal.target)) {
            return activeSubgoal.objectiveKey;
        }
        if (destinationPlan.committedDestination && this.sameCoord(destination, destinationPlan.committedDestination)) {
            return this.buildMovementObjectiveKey(mode, 'commit', destination);
        }
        return this.buildMovementObjectiveKey(mode, 'destination', destination);
    }

    private applyVirtualCombatChoice(combat: NonNullable<PartySnapshot['combat']>, playerId: PlayerId, profile: VirtualPlayerProfile): void {
        const posture = profile === 'defensive' ? CombatPosture.Defensive : CombatPosture.Offensive;
        if (combat.p1Id === playerId) {
            combat.posture.p1 = posture;
            combat.choices.p1Submitted = true;
            return;
        }

        combat.posture.p2 = posture;
        combat.choices.p2Submitted = true;
    }

    private hasCombatChoice(combat: NonNullable<PartySnapshot['combat']>, playerId: PlayerId): boolean {
        if (combat.p1Id === playerId) {
            return combat.choices.p1Submitted;
        }

        return combat.choices.p2Submitted;
    }

    private executeCtfVirtualTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        profile: VirtualPlayerProfile,
        reachablePathing: ReachablePathingState,
        activeSubgoal: VirtualSubgoalState | null,
    ): PartySnapshot | null {
        const { snapshot } = sessionState;
        const planningOptions = this.buildDynamicPlanningOptions(sessionState, player);
        const preplannedTurnSnapshot = this.resolveCtfPreplannedTurn(
            sessionState,
            player,
            reachablePathing,
            activeSubgoal,
            planningOptions,
        );
        if (preplannedTurnSnapshot) {
            return preplannedTurnSnapshot;
        }

        const prioritizedTarget = getEnemyFlagHolder(snapshot, player);
        const roleDrivenTurnSnapshot = this.resolveCtfRoleDrivenTurn(
            sessionState,
            player,
            profile,
            reachablePathing,
            planningOptions,
            prioritizedTarget,
        );
        if (roleDrivenTurnSnapshot) {
            return roleDrivenTurnSnapshot;
        }

        const targetFlag = player.state.carriedFlag ? undefined : snapshot.flag;
        if (targetFlag) {
            return this.resolveCtfTargetFlagTurn(
                sessionState,
                player,
                reachablePathing,
                planningOptions,
                targetFlag,
            );
        }

        return this.resolveCtfObjectTurn(sessionState, player, profile, reachablePathing, planningOptions);
    }

    private resolveCtfPreplannedTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        activeSubgoal: VirtualSubgoalState | null,
        planningOptions: PathPlanningOptions,
    ): PartySnapshot | null {
        const playerId = player.attributes.id;
        const subgoalDestination = activeSubgoal
            ? this.resolveSubgoalDestination(sessionState, player, reachablePathing, activeSubgoal, planningOptions)
            : null;
        if (subgoalDestination) {
            return this.finishVirtualTurn(sessionState, {
                playerId,
                destination: subgoalDestination,
                reachablePathing,
                objectiveKey: activeSubgoal.objectiveKey,
            });
        }

        const committedDestination = this.resolveCommittedDestination(sessionState, player, reachablePathing);
        return committedDestination
            ? this.finishVirtualTurn(sessionState, {
                playerId,
                destination: committedDestination,
                reachablePathing,
                objectiveKey: this.buildMovementObjectiveKey(sessionState.snapshot.mode, 'commit', committedDestination),
            })
            : null;
    }

    private resolveCtfRoleDrivenTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        profile: VirtualPlayerProfile,
        reachablePathing: ReachablePathingState,
        planningOptions: PathPlanningOptions,
        prioritizedTarget: PartyPlayer | null,
    ): PartySnapshot | null {
        if (player.state.carriedFlag) {
            const destination = selectDestinationTowardTargets(
                sessionState,
                player,
                reachablePathing,
                [player.state.spawn],
                { allowOccupiedTargets: true, planningOptions },
            );
            return this.finishVirtualTurn(sessionState, {
                playerId: player.attributes.id,
                destination,
                reachablePathing,
                objectiveKey: this.buildMovementObjectiveKey(sessionState.snapshot.mode, 'ctf:return', player.state.spawn),
            });
        }

        if (!prioritizedTarget) {
            return null;
        }

        if (profile === 'aggressive') {
            return this.resolveCtfAggressivePriorityTurn(
                sessionState,
                player,
                reachablePathing,
                planningOptions,
                prioritizedTarget,
            );
        }

        return this.resolveCtfDefensivePriorityTurn(
            sessionState,
            player,
            reachablePathing,
            planningOptions,
            prioritizedTarget,
        );
    }

    private resolveCtfAggressivePriorityTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        planningOptions: PathPlanningOptions,
        prioritizedTarget: PartyPlayer,
    ): PartySnapshot {
        const playerId = player.attributes.id;
        if (player.state.actionLeft > 0 && areCardinallyAdjacent(player.state.position, prioritizedTarget.state.position)) {
            const attackSnapshot = this.callbacks.executeAttack(
                sessionState.snapshot.id,
                playerId,
                prioritizedTarget.attributes.id,
            );
            if (attackSnapshot) {
                this.resetObjectiveTracking(sessionState, playerId);
                return attackSnapshot;
            }
        }

        const destination = selectAggressiveDestination(
            sessionState,
            player,
            reachablePathing,
            [prioritizedTarget],
            planningOptions,
        );
        return this.finishVirtualTurn(sessionState, {
            playerId,
            destination,
            reachablePathing,
            objectiveKey: this.buildPlayerObjectiveKey(sessionState.snapshot.mode, 'ctf:chase', prioritizedTarget.attributes.id),
            prioritizedAttackTargetId: prioritizedTarget.attributes.id,
        });
    }

    private resolveCtfDefensivePriorityTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        planningOptions: PathPlanningOptions,
        prioritizedTarget: PartyPlayer,
    ): PartySnapshot {
        const guardedCoord = resolveGuardedSpawnTarget(sessionState, player, prioritizedTarget);
        const destination = guardedCoord
            ? selectDestinationTowardTargets(
                sessionState,
                player,
                reachablePathing,
                [guardedCoord],
                { allowOccupiedTargets: true, planningOptions },
            )
            : null;
        return this.finishVirtualTurn(sessionState, {
            playerId: player.attributes.id,
            destination,
            reachablePathing,
            objectiveKey: this.buildPlayerObjectiveKey(sessionState.snapshot.mode, 'ctf:guard', prioritizedTarget.attributes.id),
            prioritizedAttackTargetId: prioritizedTarget.attributes.id,
        });
    }

    private resolveCtfTargetFlagTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        planningOptions: PathPlanningOptions,
        targetFlag: GridCoord,
    ): PartySnapshot {
        const destination = selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            [targetFlag],
            { allowOccupiedTargets: false, planningOptions },
        );
        if (destination) {
            return this.finishVirtualTurn(sessionState, {
                playerId: player.attributes.id,
                destination,
                reachablePathing,
                objectiveKey: this.buildMovementObjectiveKey(sessionState.snapshot.mode, 'ctf:flag', targetFlag),
            });
        }

        const doorApproachDestination = selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            getClosedDoorApproachTargets(sessionState),
            { allowOccupiedTargets: false, planningOptions },
        );
        return this.finishVirtualTurn(sessionState, {
            playerId: player.attributes.id,
            destination: doorApproachDestination,
            reachablePathing,
            objectiveKey: this.buildMovementObjectiveKey(sessionState.snapshot.mode, 'ctf:door', targetFlag),
        });
    }

    private resolveCtfObjectTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        profile: VirtualPlayerProfile,
        reachablePathing: ReachablePathingState,
        planningOptions: PathPlanningOptions,
    ): PartySnapshot | null {
        const objectDestination = selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            getBeneficialObjectTargets(sessionState.snapshot, player, profile),
            { allowOccupiedTargets: false, planningOptions },
        );
        return objectDestination
            ? this.finishVirtualTurn(sessionState, {
                playerId: player.attributes.id,
                destination: objectDestination,
                reachablePathing,
                objectiveKey: this.buildMovementObjectiveKey(
                    sessionState.snapshot.mode,
                    'ctf:object',
                    objectDestination,
                ),
            })
            : null;
    }

    private finishVirtualTurn(sessionState: SessionEntry, context: FinishVirtualTurnContext): PartySnapshot {
        const { playerId, destination, reachablePathing, objectiveKey, prioritizedAttackTargetId } = context;
        const startPlayer = sessionState.snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        const startPosition = startPlayer ? { ...startPlayer.state.position } : null;
        const startActionLeft = startPlayer?.state.actionLeft ?? 0;
        const movedSnapshot = destination
            ? this.moveVirtualPlayerAlongPath(sessionState, playerId, destination, reachablePathing, objectiveKey)
            : sessionState.snapshot;

        const latestPlayer = this.getTurnActivePlayer(movedSnapshot, playerId);
        if (!latestPlayer) {
            return movedSnapshot;
        }

        const followupAttackSnapshot = this.tryPrioritizedFollowupAttack(
            sessionState,
            movedSnapshot,
            latestPlayer,
            playerId,
            prioritizedAttackTargetId,
        );
        if (followupAttackSnapshot) {
            return followupAttackSnapshot;
        }

        if (destination) {
            return movedSnapshot;
        }

        return this.finishBlockedVirtualTurn(
            sessionState,
            movedSnapshot,
            latestPlayer,
            playerId,
            reachablePathing,
            objectiveKey,
            prioritizedAttackTargetId,
            startPosition,
            startActionLeft,
        );
    }

    private getTurnActivePlayer(snapshot: PartySnapshot, playerId: PlayerId): PartyPlayer | null {
        const latestPlayer = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        const isStillPlayersTurn = snapshot.turn.phase === TurnPhase.Turn
            && snapshot.turn.order[snapshot.turn.currentIndex] === playerId;
        return latestPlayer && isStillPlayersTurn ? latestPlayer : null;
    }

    private tryPrioritizedFollowupAttack(
        sessionState: SessionEntry,
        movedSnapshot: PartySnapshot,
        latestPlayer: PartyPlayer,
        playerId: PlayerId,
        prioritizedAttackTargetId?: PlayerId,
    ): PartySnapshot | null {
        if (!prioritizedAttackTargetId || latestPlayer.state.actionLeft <= 0) {
            return null;
        }

        const target = movedSnapshot.players.find((player) =>
            player.attributes.id === prioritizedAttackTargetId && !player.state.abandoned);
        if (!target || !areCardinallyAdjacent(latestPlayer.state.position, target.state.position)) {
            return null;
        }

        const attackSnapshot = this.callbacks.executeAttack(movedSnapshot.id, playerId, prioritizedAttackTargetId);
        if (!attackSnapshot) {
            return null;
        }

        this.resetObjectiveTracking(sessionState, playerId);
        return attackSnapshot;
    }

    private finishBlockedVirtualTurn(
        sessionState: SessionEntry,
        movedSnapshot: PartySnapshot,
        latestPlayer: PartyPlayer,
        playerId: PlayerId,
        reachablePathing: ReachablePathingState,
        objectiveKey: string,
        prioritizedAttackTargetId: PlayerId | undefined,
        startPosition: GridCoord | null,
        startActionLeft: number,
    ): PartySnapshot {
        const previousPosition = { ...latestPlayer.state.position };
        const fallbackSnapshot = this.handleBlockedVirtualTurn(
            sessionState,
            playerId,
            reachablePathing,
            {
                objectiveKey,
                objectiveTarget: null,
                objectiveTargetPlayerId: prioritizedAttackTargetId,
                reason: 'weak-path',
            },
        );

        if (this.didFallbackProgress(fallbackSnapshot, movedSnapshot, playerId, previousPosition)) {
            this.recordOutcomeFromStart(sessionState, playerId, objectiveKey, startPosition, startActionLeft, fallbackSnapshot);
            return fallbackSnapshot;
        }

        const advanceSnapshot = this.callbacks.advanceToNextPlayer(fallbackSnapshot);
        this.recordOutcomeFromStart(sessionState, playerId, objectiveKey, startPosition, startActionLeft, advanceSnapshot);
        return advanceSnapshot;
    }

    private recordOutcomeFromStart(
        sessionState: SessionEntry,
        playerId: PlayerId,
        objectiveKey: string,
        startPosition: GridCoord | null,
        startActionLeft: number,
        snapshot: PartySnapshot,
    ): void {
        if (!startPosition) {
            return;
        }

        this.recordOutcomeForObjective(
            sessionState,
            playerId,
            {
                objectiveKey,
                startPosition,
                startActionLeft,
            },
            snapshot,
        );
    }

    private moveVirtualPlayerAlongPath(
        sessionState: SessionEntry,
        playerId: PlayerId,
        destination: GridCoord,
        pathing: ReachablePathingState,
        objectiveKey: string,
    ): PartySnapshot {
        this.clearBlockedSignalsOnObjectiveChange(sessionState, playerId, objectiveKey);
        const moveContext = this.buildMoveAttemptContext(sessionState, playerId, destination, pathing, objectiveKey);
        if (!moveContext) {
            return sessionState.snapshot;
        }
        this.updateRouteCommitmentForMove(sessionState, moveContext.startPlayer, objectiveKey, destination);

        if (this.shouldPauseForReservationHold(sessionState, playerId, moveContext)) {
            return sessionState.snapshot;
        }

        if (!moveContext.nextStep) {
            return this.handleMoveFallbackAndRecord(
                sessionState,
                playerId,
                pathing,
                moveContext,
                objectiveKey,
                true,
            );
        }

        const plannedStepResolution = this.resolvePlannedStep(sessionState, playerId, pathing, destination, objectiveKey, moveContext);
        if (plannedStepResolution.fallbackSnapshot) {
            return plannedStepResolution.fallbackSnapshot;
        }
        const plannedStep = plannedStepResolution.plannedStep;
        if (!plannedStep) {
            return sessionState.snapshot;
        }

        const movedSnapshot = this.callbacks.movePlayer(sessionState.snapshot.id, playerId, plannedStep, false, NO_OP_LOGGER);
        if (movedSnapshot) {
            this.clearBlockedMoveSignals(sessionState, playerId);
            this.recordOutcomeFromStart(
                sessionState,
                playerId,
                objectiveKey,
                moveContext.startPosition,
                moveContext.startActionLeft,
                movedSnapshot,
            );
            return movedSnapshot;
        }

        this.recordBlockedMoveAttempt(sessionState, playerId, plannedStep);
        return this.handleMoveFallbackAndRecord(
            sessionState,
            playerId,
            pathing,
            moveContext,
            objectiveKey,
        );
    }

    private clearBlockedSignalsOnObjectiveChange(sessionState: SessionEntry, playerId: PlayerId, objectiveKey: string): void {
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, playerId);
        if (stuckState.lastObjectiveKey !== objectiveKey) {
            this.clearBlockedMoveSignals(sessionState, playerId);
        }
    }

    private buildMoveAttemptContext(
        sessionState: SessionEntry,
        playerId: PlayerId,
        destination: GridCoord,
        pathing: ReachablePathingState,
        objectiveKey: string,
    ): MoveAttemptContext | null {
        const reservationResolution = this.resolveReservations(sessionState, this.buildMoveIntents(sessionState));
        const startPlayer = sessionState.snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!startPlayer) {
            return null;
        }

        const dynamicPlanningOptions = this.buildDynamicPlanningOptions(
            sessionState,
            startPlayer,
            reservationResolution,
            destination,
        );
        const fallbackContext: ReachableFallbackContext = {
            objectiveKey,
            objectiveTarget: destination,
            reason: 'blocked-step',
            planningOptions: dynamicPlanningOptions,
        };
        const path = buildPathToDestination(destination, pathing);
        const reservedStep = reservationResolution.reservedStepByPlayerId.get(playerId) ?? null;
        return {
            reservationResolution,
            reservedStep,
            startPlayer,
            startPosition: { ...startPlayer.state.position },
            startActionLeft: startPlayer.state.actionLeft,
            fallbackContext,
            nextStep: path[0] ?? null,
        };
    }

    private updateRouteCommitmentForMove(
        sessionState: SessionEntry,
        startPlayer: PartyPlayer,
        objectiveKey: string,
        destination: GridCoord,
    ): void {
        if (objectiveKey !== RECOVERY_OBJECTIVE_KEY) {
            this.setRouteCommitment(sessionState, startPlayer, objectiveKey, destination);
        }
    }

    private shouldPauseForReservationHold(
        sessionState: SessionEntry,
        playerId: PlayerId,
        context: MoveAttemptContext,
    ): boolean {
        // A reservation "hold" is advisory; do not freeze if a legal forward step remains.
        return context.reservationResolution.holdPlayerIds.has(playerId)
            && !context.reservedStep
            && (!context.nextStep || !this.isStepCurrentlyLegal(sessionState, playerId, context.nextStep));
    }

    private resolvePlannedStep(
        sessionState: SessionEntry,
        playerId: PlayerId,
        pathing: ReachablePathingState,
        destination: GridCoord,
        objectiveKey: string,
        context: MoveAttemptContext,
    ): PlannedStepResolution {
        const scoredTiles = this.scoreReachableTiles(
            sessionState,
            context.startPlayer,
            pathing,
            context.fallbackContext,
        );
        const directStepScore = scoredTiles.find((candidate) => context.nextStep && this.sameCoord(candidate.coord, context.nextStep));
        const bestStepScore = scoredTiles[0];
        const bestStepIsImmediateMove = !!bestStepScore
            && this.manhattanDistance(context.startPlayer.state.position, bestStepScore.coord) === 1;
        const shouldFallbackFromWeakDirectStep = !!directStepScore
            && !!bestStepScore
            && bestStepIsImmediateMove
            && directStepScore.progressScore <= 0
            && bestStepScore.progressScore >= directStepScore.progressScore
            && !!context.nextStep
            && !this.sameCoord(bestStepScore.coord, context.nextStep)
            && bestStepScore.totalScore >= directStepScore.totalScore + WEAK_STEP_SCORE_MARGIN;
        const plannedStepWithoutReservation = shouldFallbackFromWeakDirectStep && bestStepScore
            ? bestStepScore.coord
            : context.nextStep;
        if (!plannedStepWithoutReservation) {
            return { plannedStep: null };
        }

        const plannedStepReservedByOther = this.isStepReservedByOtherPlayer(
            context.reservationResolution,
            playerId,
            plannedStepWithoutReservation,
        );
        if (plannedStepReservedByOther && !context.reservedStep) {
            return {
                plannedStep: null,
                fallbackSnapshot: this.handleMoveFallbackAndRecord(
                    sessionState,
                    playerId,
                    pathing,
                    context,
                    objectiveKey,
                ),
            };
        }

        const plannedStep = this.selectReservationAwarePlannedStep(
            sessionState,
            playerId,
            pathing,
            destination,
            objectiveKey,
            context,
            plannedStepWithoutReservation,
        );
        return { plannedStep };
    }

    private selectReservationAwarePlannedStep(
        sessionState: SessionEntry,
        playerId: PlayerId,
        pathing: ReachablePathingState,
        destination: GridCoord,
        objectiveKey: string,
        context: MoveAttemptContext,
        plannedStepWithoutReservation: GridCoord,
    ): GridCoord {
        const reservationCanOverride = objectiveKey !== RECOVERY_OBJECTIVE_KEY
            && !!context.reservedStep
            && this.manhattanDistance(context.startPlayer.state.position, context.reservedStep) === 1
            && pathing.travelCostByCoord.has(this.coordKey(context.reservedStep))
            && this.shouldUseReservedStepOverride(
                sessionState,
                context.reservationResolution,
                playerId,
                plannedStepWithoutReservation,
                context.reservedStep,
            );
        return reservationCanOverride ? context.reservedStep ?? destination : plannedStepWithoutReservation;
    }

    private handleMoveFallbackAndRecord(
        sessionState: SessionEntry,
        playerId: PlayerId,
        pathing: ReachablePathingState,
        context: MoveAttemptContext,
        objectiveKey: string,
        clearRouteCommitment = false,
    ): PartySnapshot {
        if (clearRouteCommitment) {
            this.clearRouteCommitment(sessionState, playerId);
        }

        const fallbackSnapshot = this.handleBlockedVirtualTurn(
            sessionState,
            playerId,
            pathing,
            context.fallbackContext,
            context.reservationResolution,
        );
        this.recordOutcomeFromStart(
            sessionState,
            playerId,
            objectiveKey,
            context.startPosition,
            context.startActionLeft,
            fallbackSnapshot,
        );
        return fallbackSnapshot;
    }

    private handleBlockedVirtualTurn(
        sessionState: SessionEntry,
        playerId: PlayerId,
        reachablePathing: ReachablePathingState,
        fallbackContext?: ReachableFallbackContext,
        reservationResolution?: ReservationResolution,
    ): PartySnapshot {
        const { snapshot } = sessionState;
        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player) {
            return this.callbacks.advanceToNextPlayer(snapshot);
        }

        const reservation = reservationResolution ?? this.resolveReservations(sessionState, this.buildMoveIntents(sessionState));
        const reservedStep = reservation.reservedStepByPlayerId.get(playerId);
        if (reservedStep) {
            const movedSnapshot = this.callbacks.movePlayer(snapshot.id, playerId, reservedStep, false, NO_OP_LOGGER);
            if (movedSnapshot) {
                return movedSnapshot;
            }

            this.recordBlockedMoveAttempt(sessionState, playerId, reservedStep);
        }

        const effectiveFallbackContext: ReachableFallbackContext = {
            ...(fallbackContext ?? {
                objectiveKey: this.buildIdleObjectiveKey(snapshot.mode),
                objectiveTarget: null,
                reason: 'blocked-step',
            }),
            planningOptions: fallbackContext?.planningOptions ?? this.buildDynamicPlanningOptions(
                sessionState,
                player,
                reservation,
                fallbackContext?.objectiveTarget ?? null,
            ),
        };

        const fallbackSnapshot = this.chooseFallbackAction(
            sessionState,
            player,
            reachablePathing,
            effectiveFallbackContext,
            reservation,
        );
        if (fallbackSnapshot) {
            return fallbackSnapshot;
        }

        if (player.state.movementLeft <= 0 && player.state.actionLeft <= 0) {
            return this.callbacks.advanceToNextPlayer(snapshot);
        }

        return snapshot;
    }

    private chooseFallbackAction(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
        reservation: ReservationResolution,
    ): PartySnapshot | null {
        const profile = getVirtualProfile(player);

        const fallbackAttempts: (() => PartySnapshot | null)[] = [
            () => this.tryFallbackAttack(sessionState, player),
            () => this.tryUseEnvironmentAction(sessionState, player, profile),
            () => this.tryFallbackLocalBlockageResolution(sessionState, player, reachablePathing, fallbackContext, reservation),
            () => this.tryFallbackTacticalTileMove(sessionState, player, reachablePathing, fallbackContext),
            () => this.tryFallbackStrategicRerouteMove(sessionState, player, reachablePathing, fallbackContext),
            () => this.tryFallbackStrategicSubgoalMove(sessionState, player, reachablePathing, fallbackContext),
            () => this.tryFallbackPurposefulHold(sessionState, player, fallbackContext, reservation),
            () => this.tryFallbackExplorationMove(sessionState, player, reachablePathing),
        ];

        for (const attempt of fallbackAttempts) {
            const fallbackSnapshot = attempt();
            if (fallbackSnapshot) {
                return fallbackSnapshot;
            }
        }

        return null;
    }

    private tryFallbackAttack(sessionState: SessionEntry, player: PartyPlayer): PartySnapshot | null {
        const attackSnapshot = this.tryAttackAdjacentOpponent(sessionState.snapshot, player);
        if (!attackSnapshot) {
            return null;
        }

        this.resetObjectiveTracking(sessionState, player.attributes.id);
        return attackSnapshot;
    }

    private tryFallbackLocalBlockageResolution(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
        reservation: ReservationResolution,
    ): PartySnapshot | null {
        const localResolution = this.resolveLocalBlockage(
            sessionState,
            player,
            reachablePathing,
            fallbackContext,
            reservation,
        );
        if (localResolution.action === 'hold') {
            this.setHoldSubgoal(sessionState, player.attributes.id, SUBGOAL_SHORT_TURNS);
            return sessionState.snapshot;
        }

        if (!localResolution.step) {
            return null;
        }

        const subgoalKind: VirtualSubgoalKind = localResolution.action === 'yield' ? 'yield-lane' : 'staging-tile';
        return this.tryMoveWithSubgoal(
            sessionState,
            player.attributes.id,
            localResolution.step,
            subgoalKind,
            `subgoal:${subgoalKind}`,
            SUBGOAL_SHORT_TURNS,
        );
    }

    private tryFallbackTacticalTileMove(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
    ): PartySnapshot | null {
        const tacticalTile = this.chooseTacticallyStrongTile(
            sessionState,
            player,
            reachablePathing,
            fallbackContext,
        );
        if (!tacticalTile) {
            return null;
        }

        return this.tryMoveToReachableDestinationWithSubgoal(
            sessionState,
            player.attributes.id,
            tacticalTile,
            reachablePathing,
            'staging-tile',
            'subgoal:tactical',
            SUBGOAL_SHORT_TURNS,
        );
    }

    private tryFallbackStrategicRerouteMove(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
    ): PartySnapshot | null {
        const strategicReroute = this.chooseBestReachableTile(
            sessionState,
            player,
            reachablePathing,
            fallbackContext,
        );
        if (!strategicReroute) {
            return null;
        }

        return this.tryMoveToReachableDestinationWithSubgoal(
            sessionState,
            player.attributes.id,
            strategicReroute,
            reachablePathing,
            'staging-tile',
            'subgoal:reroute',
            SUBGOAL_SHORT_TURNS,
        );
    }

    private tryFallbackStrategicSubgoalMove(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
    ): PartySnapshot | null {
        const subgoalDestination = this.selectStrategicSubgoalDestination(
            sessionState,
            player,
            reachablePathing,
            fallbackContext,
        );
        if (!subgoalDestination) {
            return null;
        }

        const subgoalKind: VirtualSubgoalKind = sessionState.snapshot.mode === GameMode.Ctf
            ? 'intercept-corridor'
            : 'staging-tile';
        return this.tryMoveToReachableDestinationWithSubgoal(
            sessionState,
            player.attributes.id,
            subgoalDestination,
            reachablePathing,
            subgoalKind,
            `subgoal:${subgoalKind}`,
            SUBGOAL_DEFAULT_TURNS,
        );
    }

    private tryFallbackPurposefulHold(
        sessionState: SessionEntry,
        player: PartyPlayer,
        fallbackContext: ReachableFallbackContext,
        reservation: ReservationResolution,
    ): PartySnapshot | null {
        if (!this.shouldPurposefullyHoldPosition(sessionState, player, fallbackContext, reservation)) {
            return null;
        }

        this.setHoldSubgoal(sessionState, player.attributes.id, SUBGOAL_SHORT_TURNS);
        return sessionState.snapshot;
    }

    private tryFallbackExplorationMove(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
    ): PartySnapshot | null {
        const explorationDestination = selectExplorationDestination(player.state.position, reachablePathing);
        if (!explorationDestination) {
            return null;
        }

        const explorationPath = buildPathToDestination(explorationDestination, reachablePathing);
        const explorationStep = explorationPath[0];
        return explorationStep ? this.tryMoveStep(sessionState, player.attributes.id, explorationStep) : null;
    }

    private tryMoveToReachableDestinationWithSubgoal(
        sessionState: SessionEntry,
        playerId: PlayerId,
        destination: GridCoord,
        reachablePathing: ReachablePathingState,
        subgoalKind: VirtualSubgoalKind,
        subgoalKeyKind: string,
        turnsRemaining: number,
    ): PartySnapshot | null {
        const path = buildPathToDestination(destination, reachablePathing);
        const step = path[0];
        if (!step) {
            return null;
        }

        return this.tryMoveWithSubgoal(
            sessionState,
            playerId,
            step,
            subgoalKind,
            subgoalKeyKind,
            turnsRemaining,
            destination,
        );
    }

    private tryMoveWithSubgoal(
        sessionState: SessionEntry,
        playerId: PlayerId,
        step: GridCoord,
        subgoalKind: VirtualSubgoalKind,
        subgoalKeyKind: string,
        turnsRemaining: number,
        target: GridCoord = step,
    ): PartySnapshot | null {
        const movedSnapshot = this.tryMoveStep(sessionState, playerId, step);
        if (!movedSnapshot) {
            return null;
        }

        this.setSubgoal(
            sessionState,
            playerId,
            {
                kind: subgoalKind,
                objectiveKey: this.buildMovementObjectiveKey(sessionState.snapshot.mode, subgoalKeyKind, target),
                target,
                turnsRemaining,
                createdAtTurn: this.getTurnCounter(sessionState.snapshot),
            },
        );
        return movedSnapshot;
    }

    private setHoldSubgoal(sessionState: SessionEntry, playerId: PlayerId, turnsRemaining: number): void {
        this.setSubgoal(
            sessionState,
            playerId,
            {
                kind: 'hold-exit',
                objectiveKey: this.buildIdleObjectiveKey(sessionState.snapshot.mode),
                target: null,
                turnsRemaining,
                createdAtTurn: this.getTurnCounter(sessionState.snapshot),
            },
        );
    }

    private getSubgoalMap(sessionState: SessionEntry): Map<PlayerId, VirtualSubgoalState> {
        if (!sessionState.virtualSubgoalByPlayerId) {
            sessionState.virtualSubgoalByPlayerId = new Map<PlayerId, VirtualSubgoalState>();
        }

        return sessionState.virtualSubgoalByPlayerId;
    }

    private getRouteCommitmentMap(sessionState: SessionEntry): Map<PlayerId, VirtualRouteCommitmentState> {
        if (!sessionState.virtualRouteCommitmentByPlayerId) {
            sessionState.virtualRouteCommitmentByPlayerId = new Map<PlayerId, VirtualRouteCommitmentState>();
        }

        return sessionState.virtualRouteCommitmentByPlayerId;
    }

    private getActiveSubgoal(sessionState: SessionEntry, player: PartyPlayer): VirtualSubgoalState | null {
        const subgoalMap = this.getSubgoalMap(sessionState);
        const subgoal = subgoalMap.get(player.attributes.id);
        if (!subgoal) {
            return null;
        }

        if (subgoal.turnsRemaining <= 0 || this.shouldDropSubgoal(sessionState, player, subgoal)) {
            subgoalMap.delete(player.attributes.id);
            return null;
        }

        return subgoal;
    }

    private shouldDropSubgoal(sessionState: SessionEntry, player: PartyPlayer, subgoal: VirtualSubgoalState): boolean {
        if (subgoal.targetPlayerId) {
            const trackedPlayer = sessionState.snapshot.players.find((candidate) =>
                candidate.attributes.id === subgoal.targetPlayerId && !candidate.state.abandoned);
            if (!trackedPlayer) {
                return true;
            }
        }

        if (!subgoal.target) {
            return false;
        }

        const tileType = getTileTypeAt(sessionState.grid, subgoal.target.row, subgoal.target.col);
        const tilePassable = tileType === TILE_DOOR_CLOSED_ID || isPassableTile(sessionState.grid, subgoal.target.row, subgoal.target.col);
        if (!tilePassable) {
            return true;
        }

        if (this.hasUrgentFlagStateShift(sessionState.snapshot, player, subgoal)) {
            return true;
        }

        return false;
    }

    private setSubgoal(
        sessionState: SessionEntry,
        playerId: PlayerId,
        subgoal: VirtualSubgoalState,
    ): void {
        this.getSubgoalMap(sessionState).set(playerId, {
            ...subgoal,
            turnsRemaining: Math.max(1, subgoal.turnsRemaining),
        });
    }

    private clearSubgoal(sessionState: SessionEntry, playerId: PlayerId): void {
        this.getSubgoalMap(sessionState).delete(playerId);
    }

    private resolveSubgoalDestination(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        subgoal: VirtualSubgoalState,
        planningOptions: PathPlanningOptions,
    ): GridCoord | null {
        if (subgoal.targetPlayerId) {
            const targetPlayer = sessionState.snapshot.players.find((candidate) =>
                candidate.attributes.id === subgoal.targetPlayerId && !candidate.state.abandoned);
            if (targetPlayer) {
                return selectDestinationTowardTargets(
                    sessionState,
                    player,
                    reachablePathing,
                    [targetPlayer.state.position],
                    { allowOccupiedTargets: true, planningOptions },
                );
            }
        }

        if (!subgoal.target) {
            return null;
        }

        return selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            [subgoal.target],
            { allowOccupiedTargets: true, planningOptions },
        );
    }

    private resolveCommittedDestination(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
    ): GridCoord | null {
        const commitment = this.getRouteCommitmentMap(sessionState).get(player.attributes.id);
        if (!commitment) {
            return null;
        }

        if (commitment.turnsRemaining <= 0) {
            this.clearRouteCommitment(sessionState, player.attributes.id);
            return null;
        }

        const boardSignature = this.buildCommitmentBoardSignature(sessionState.snapshot, player);
        if (boardSignature !== commitment.boardSignature) {
            this.clearRouteCommitment(sessionState, player.attributes.id);
            return null;
        }

        if (!reachablePathing.travelCostByCoord.has(commitment.destinationKey)) {
            this.clearRouteCommitment(sessionState, player.attributes.id);
            return null;
        }

        return parseCoordKey(commitment.destinationKey);
    }

    private setRouteCommitment(
        sessionState: SessionEntry,
        player: PartyPlayer,
        objectiveKey: string,
        destination: GridCoord,
    ): void {
        if (objectiveKey === RECOVERY_OBJECTIVE_KEY) {
            this.clearRouteCommitment(sessionState, player.attributes.id);
            return;
        }

        this.getRouteCommitmentMap(sessionState).set(player.attributes.id, {
            objectiveKey,
            destinationKey: this.coordKey(destination),
            turnsRemaining: ROUTE_COMMITMENT_TURNS,
            boardSignature: this.buildCommitmentBoardSignature(sessionState.snapshot, player),
        });
    }

    private clearRouteCommitment(sessionState: SessionEntry, playerId: PlayerId): void {
        this.getRouteCommitmentMap(sessionState).delete(playerId);
    }

    private buildCommitmentBoardSignature(snapshot: PartySnapshot, player: PartyPlayer): string {
        const enemyFlagHolder = getEnemyFlagHolder(snapshot, player)?.attributes.id ?? 'none';
        const carriedFlagState = player.state.carriedFlag ? 'carry' : 'nocarry';
        const flagKey = snapshot.flag ? this.coordKey(snapshot.flag) : 'none';
        const adjacentThreat = getOpponents(snapshot, player)
            .filter((opponent) => this.manhattanDistance(player.state.position, opponent.state.position) <= 1)
            .length;
        return `${snapshot.mode}|${carriedFlagState}|${flagKey}|${enemyFlagHolder}|${player.state.health}|${adjacentThreat}`;
    }

    private hasUrgentFlagStateShift(snapshot: PartySnapshot, player: PartyPlayer, subgoal: VirtualSubgoalState): boolean {
        if (snapshot.mode !== GameMode.Ctf) {
            return false;
        }

        if (player.state.carriedFlag) {
            return subgoal.kind !== 'intercept-corridor' && subgoal.kind !== 'hold-exit' && subgoal.kind !== 'yield-lane';
        }

        const enemyFlagHolder = getEnemyFlagHolder(snapshot, player);
        if (enemyFlagHolder) {
            return subgoal.kind !== 'intercept-corridor' && subgoal.targetPlayerId !== enemyFlagHolder.attributes.id;
        }

        return false;
    }

    private getTurnCounter(snapshot: PartySnapshot): number {
        return snapshot.turn.currentIndex + snapshot.turn.order.length;
    }

    private selectFfaTargetEvaluation(
        sessionState: SessionEntry,
        player: PartyPlayer,
        planningOptions: PathPlanningOptions,
        profile: VirtualPlayerProfile,
    ): FfaTargetEvaluation | null {
        if (sessionState.snapshot.mode === GameMode.Ctf) {
            return null;
        }

        const opponents = getOpponents(sessionState.snapshot, player);
        if (!opponents.length) {
            return null;
        }

        const playerPositionKey = this.coordKey(player.state.position);
        const congestionCostByCoord = planningOptions.congestionCostByCoord;
        const maxHealth = Math.max(1, player.attributes.stats.maxHealth);

        const evaluations = opponents.map((target) => {
            const targetDistanceByCoord = getStepDistanceMapToTargetPositions(
                sessionState,
                [target.state.position],
                player.attributes.id,
                true,
                planningOptions,
            );
            const distance = targetDistanceByCoord.get(playerPositionKey) ?? Number.POSITIVE_INFINITY;
            const weakness = (maxHealth - target.state.health) / maxHealth;
            const congestion = this.computeFfaTargetCongestion(target.state.position, congestionCostByCoord);
            const exposure = this.computeFfaTargetExposure(target, opponents);
            const distanceWeight = profile === 'aggressive' ? FFA_TARGET_DISTANCE_WEIGHT_AGGRESSIVE : FFA_TARGET_DISTANCE_WEIGHT_DEFENSIVE;
            const weaknessWeight = profile === 'aggressive' ? FFA_TARGET_WEAKNESS_WEIGHT_AGGRESSIVE : FFA_TARGET_WEAKNESS_WEIGHT_DEFENSIVE;
            const congestionWeight = profile === 'aggressive' ? FFA_TARGET_CONGESTION_WEIGHT_AGGRESSIVE : FFA_TARGET_CONGESTION_WEIGHT_DEFENSIVE;
            const exposureWeight = profile === 'aggressive' ? FFA_TARGET_EXPOSURE_WEIGHT_AGGRESSIVE : FFA_TARGET_EXPOSURE_WEIGHT_DEFENSIVE;
            const utility = (
                weakness * weaknessWeight
                - (Number.isFinite(distance) ? distance : FFA_DISTANCE_FALLBACK) / distanceWeight
                - congestion * congestionWeight
                - exposure * exposureWeight
            );

            return {
                target,
                utility,
                congestion,
                exposure,
            };
        })
            .sort((left, right) =>
                right.utility - left.utility
                || left.congestion - right.congestion
                || left.target.state.health - right.target.state.health
                || left.target.attributes.id.localeCompare(right.target.attributes.id),
            );

        return evaluations[0] ?? null;
    }

    private shouldReevaluateFfaChase(
        evaluation: FfaTargetEvaluation | null,
        profile: VirtualPlayerProfile,
    ): boolean {
        if (!evaluation) {
            return false;
        }

        const badChaseThreshold = profile === 'aggressive' ? FFA_BAD_CHASE_THRESHOLD_AGGRESSIVE : FFA_BAD_CHASE_THRESHOLD_DEFENSIVE;
        return evaluation.utility < badChaseThreshold;
    }

    private selectFfaAlternativeDestination(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        planningOptions: PathPlanningOptions,
        profile: VirtualPlayerProfile,
    ): GridCoord | null {
        const sanctuaryDestination = selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            getBeneficialObjectTargets(sessionState.snapshot, player, profile),
            { allowOccupiedTargets: false, planningOptions },
        );
        if (sanctuaryDestination) {
            return sanctuaryDestination;
        }

        if (profile === 'defensive') {
            return selectDefensiveDestination(sessionState, player, reachablePathing, planningOptions);
        }

        return this.chooseBestReachableTile(
            sessionState,
            player,
            reachablePathing,
            {
                objectiveKey: this.buildIdleObjectiveKey(sessionState.snapshot.mode),
                objectiveTarget: null,
                reason: 'weak-path',
                planningOptions,
            },
        );
    }

    private computeFfaTargetCongestion(
        targetPosition: GridCoord,
        congestionCostByCoord: Map<string, number> | undefined,
    ): number {
        if (!congestionCostByCoord) {
            return 0;
        }

        const centerCost = congestionCostByCoord.get(this.coordKey(targetPosition)) ?? 0;
        const neighborCost = CARDINAL_DIRECTIONS.reduce((sum, direction) => {
            const neighbor = { row: targetPosition.row + direction.row, col: targetPosition.col + direction.col };
            return sum + (congestionCostByCoord.get(this.coordKey(neighbor)) ?? 0);
        }, 0);

        return centerCost + (neighborCost * FFA_NEIGHBOR_CONGESTION_WEIGHT);
    }

    private computeFfaTargetExposure(target: PartyPlayer, opponents: PartyPlayer[]): number {
        return opponents
            .filter((candidate) => candidate.attributes.id !== target.attributes.id)
            .reduce((score, candidate) => {
                const distance = this.manhattanDistance(target.state.position, candidate.state.position);
                if (distance <= 1) {
                    return score + 1;
                }
                if (distance === 2) {
                    return score + FFA_EXPOSURE_NEAR_WEIGHT;
                }
                return score;
            }, 0);
    }

    private resolveLocalBlockage(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
        reservation: ReservationResolution,
    ): LocalBlockageResolution {
        const blockedCoord = this.getAdjacentBlockedCoord(sessionState, player);
        if (!blockedCoord) {
            return { action: 'none' };
        }

        if (this.shouldYieldToBlocker(sessionState, player, blockedCoord, reservation)) {
            return this.resolveYieldAction(
                sessionState,
                player,
                reachablePathing,
                blockedCoord,
                fallbackContext,
            );
        }

        const sidestep = this.chooseLocalSidestep(
            sessionState,
            player,
            reachablePathing,
            blockedCoord,
            fallbackContext,
        );
        if (sidestep) {
            return { action: 'sidestep', step: sidestep };
        }

        return this.resolveLocalHoldDecision(
            sessionState,
            player,
            fallbackContext,
            reservation,
            blockedCoord,
        );
    }

    private getAdjacentBlockedCoord(sessionState: SessionEntry, player: PartyPlayer): GridCoord | null {
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, player.attributes.id);
        if (!stuckState.lastBlockedTileKey) {
            return null;
        }

        const blockedCoord = parseCoordKey(stuckState.lastBlockedTileKey);
        if (this.manhattanDistance(player.state.position, blockedCoord) !== 1) {
            return null;
        }

        return blockedCoord;
    }

    private shouldYieldToBlocker(
        sessionState: SessionEntry,
        player: PartyPlayer,
        blockedCoord: GridCoord,
        reservation: ReservationResolution,
    ): boolean {
        const blocker = sessionState.snapshot.players.find((candidate) =>
            candidate.attributes.id !== player.attributes.id
            && !candidate.state.abandoned
            && this.sameCoord(candidate.state.position, blockedCoord),
        );
        const ownIntent = reservation.intentsByPlayerId.get(player.attributes.id);
        const blockerIntent = blocker ? reservation.intentsByPlayerId.get(blocker.attributes.id) : undefined;
        const blockerHasHigherPriority = !!blocker
            && this.areAlliesInCtf(sessionState.snapshot, player, blocker)
            && (blockerIntent?.priority ?? 0) > (ownIntent?.priority ?? 0);
        const blockerIsLaneCritical = blockerIntent?.role === VirtualMoveRole.FlagCarrierReturn
            || blockerIntent?.role === VirtualMoveRole.InterceptEnemyCarrier;
        return blockerHasHigherPriority || blockerIsLaneCritical;
    }

    private resolveYieldAction(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        blockedCoord: GridCoord,
        fallbackContext: ReachableFallbackContext,
    ): LocalBlockageResolution {
        const yieldStep = this.chooseLocalYieldStep(
            sessionState,
            player,
            reachablePathing,
            blockedCoord,
            fallbackContext,
        );
        if (yieldStep) {
            return { action: 'yield', step: yieldStep };
        }
        return { action: 'hold' };
    }

    private resolveLocalHoldDecision(
        sessionState: SessionEntry,
        player: PartyPlayer,
        fallbackContext: ReachableFallbackContext,
        reservation: ReservationResolution,
        blockedCoord: GridCoord,
    ): LocalBlockageResolution {
        if (this.shouldPurposefullyHoldPosition(sessionState, player, fallbackContext, reservation, blockedCoord)) {
            return { action: 'hold' };
        }
        return { action: 'none' };
    }

    private chooseLocalYieldStep(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        blockedCoord: GridCoord,
        fallbackContext: ReachableFallbackContext,
    ): GridCoord | null {
        const candidates = this.getAdjacentReachableSteps(player, reachablePathing)
            .filter((coord) => !this.sameCoord(coord, blockedCoord));
        if (!candidates.length) {
            return null;
        }

        const objectiveTarget = this.resolveFallbackObjectiveTarget(sessionState, player, fallbackContext);
        const objectiveDistanceByCoord = objectiveTarget
            ? getStepDistanceMapToTargetPositions(
                sessionState,
                [objectiveTarget],
                player.attributes.id,
                true,
                fallbackContext.planningOptions,
            )
            : null;
        const currentObjectiveDistance = objectiveDistanceByCoord
            ? (objectiveDistanceByCoord.get(this.coordKey(player.state.position)) ?? Number.POSITIVE_INFINITY)
            : Number.POSITIVE_INFINITY;

        const [bestYield] = candidates
            .map((coord) => {
                const objectiveDistance = objectiveDistanceByCoord?.get(this.coordKey(coord)) ?? currentObjectiveDistance;
                const objectiveRegression = Number.isFinite(currentObjectiveDistance) && Number.isFinite(objectiveDistance)
                    ? Math.max(0, objectiveDistance - currentObjectiveDistance)
                    : 0;
                const mobility = this.countLegalExitOptions(sessionState, player.attributes.id, coord);
                const blockerDistance = this.manhattanDistance(coord, blockedCoord);
                const score = blockerDistance * 2 + mobility - objectiveRegression * 2;
                return { coord, objectiveRegression, score };
            })
            .sort((left, right) =>
                right.score - left.score
                || left.objectiveRegression - right.objectiveRegression
                || left.coord.row - right.coord.row
                || left.coord.col - right.coord.col,
            );

        return bestYield?.coord ?? null;
    }

    private chooseLocalSidestep(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        blockedCoord: GridCoord,
        fallbackContext: ReachableFallbackContext,
    ): GridCoord | null {
        const rowDelta = blockedCoord.row - player.state.position.row;
        const sideDirections = rowDelta !== 0
            ? [{ row: 0, col: -1 }, { row: 0, col: 1 }]
            : [{ row: -1, col: 0 }, { row: 1, col: 0 }];
        const sideCandidatesByKey = new Set(
            sideDirections.map((direction) =>
                this.coordKey({ row: player.state.position.row + direction.row, col: player.state.position.col + direction.col })),
        );
        const candidates = this.getAdjacentReachableSteps(player, reachablePathing)
            .filter((coord) => sideCandidatesByKey.has(this.coordKey(coord)));
        if (!candidates.length) {
            return null;
        }

        const objectiveTarget = this.resolveFallbackObjectiveTarget(sessionState, player, fallbackContext);
        const objectiveDistanceByCoord = objectiveTarget
            ? getStepDistanceMapToTargetPositions(
                sessionState,
                [objectiveTarget],
                player.attributes.id,
                true,
                fallbackContext.planningOptions,
            )
            : null;
        const currentObjectiveDistance = objectiveDistanceByCoord
            ? (objectiveDistanceByCoord.get(this.coordKey(player.state.position)) ?? Number.POSITIVE_INFINITY)
            : Number.POSITIVE_INFINITY;
        const currentMobility = this.countLegalExitOptions(sessionState, player.attributes.id, player.state.position);

        const [bestSidestep] = candidates
            .map((coord) => {
                const objectiveDistance = objectiveDistanceByCoord?.get(this.coordKey(coord)) ?? currentObjectiveDistance;
                const objectiveRegression = Number.isFinite(currentObjectiveDistance) && Number.isFinite(objectiveDistance)
                    ? Math.max(0, objectiveDistance - currentObjectiveDistance)
                    : 0;
                const mobility = this.countLegalExitOptions(sessionState, player.attributes.id, coord);
                const mobilityGain = mobility - currentMobility;
                const score = mobilityGain * 2 - objectiveRegression;
                return {
                    coord,
                    mobilityGain,
                    objectiveRegression,
                    score,
                };
            })
            .filter((candidate) =>
                candidate.objectiveRegression <= LOCAL_BLOCKAGE_MAX_OBJECTIVE_REGRESSION
                && (
                    candidate.mobilityGain >= LOCAL_BLOCKAGE_MIN_MOBILITY_GAIN
                    || candidate.objectiveRegression <= 0
                ))
            .sort((left, right) =>
                right.score - left.score
                || right.mobilityGain - left.mobilityGain
                || left.objectiveRegression - right.objectiveRegression
                || left.coord.row - right.coord.row
                || left.coord.col - right.coord.col,
            );

        return bestSidestep?.coord ?? null;
    }

    private chooseTacticallyStrongTile(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
    ): GridCoord | null {
        const [bestTacticalTile] = this.scoreReachableTiles(sessionState, player, reachablePathing, fallbackContext)
            .filter((candidate) => this.manhattanDistance(player.state.position, candidate.coord) === 1)
            .filter((candidate) =>
                candidate.tacticalScore >= TACTICAL_FALLBACK_MIN_TACTICAL_SCORE
                && candidate.totalScore >= TACTICAL_FALLBACK_MIN_TOTAL_SCORE);

        return bestTacticalTile?.coord ?? null;
    }

    private selectStrategicSubgoalDestination(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
    ): GridCoord | null {
        const { snapshot } = sessionState;
        const profile = getVirtualProfile(player);
        const planningOptions = fallbackContext.planningOptions ?? this.buildDynamicPlanningOptions(sessionState, player);

        if (snapshot.mode === GameMode.Ctf) {
            const enemyCarrier = getEnemyFlagHolder(snapshot, player);
            if (enemyCarrier) {
                const interceptDestination = selectDestinationTowardTargets(
                    sessionState,
                    player,
                    reachablePathing,
                    [enemyCarrier.state.position],
                    { allowOccupiedTargets: true, planningOptions },
                );
                if (interceptDestination) {
                    return interceptDestination;
                }
            }

            if (player.state.carriedFlag) {
                const returnDestination = selectDestinationTowardTargets(
                    sessionState,
                    player,
                    reachablePathing,
                    [player.state.spawn],
                    { allowOccupiedTargets: true, planningOptions },
                );
                if (returnDestination) {
                    return returnDestination;
                }
            }
        }

        const doorSubgoal = selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            getClosedDoorApproachTargets(sessionState),
            { allowOccupiedTargets: false, planningOptions },
        );
        if (doorSubgoal) {
            return doorSubgoal;
        }

        return selectDestinationTowardTargets(
            sessionState,
            player,
            reachablePathing,
            getBeneficialObjectTargets(snapshot, player, profile),
            { allowOccupiedTargets: false, planningOptions },
        );
    }

    private shouldPurposefullyHoldPosition(
        sessionState: SessionEntry,
        player: PartyPlayer,
        fallbackContext: ReachableFallbackContext,
        reservation: ReservationResolution,
        blockedCoord?: GridCoord,
    ): boolean {
        if (reservation.holdPlayerIds.has(player.attributes.id)) {
            return true;
        }

        const objectiveTarget = this.resolveFallbackObjectiveTarget(sessionState, player, fallbackContext);
        if (!objectiveTarget) {
            return false;
        }

        const roleContext = this.classifyMoveRole(sessionState, player);
        if (sessionState.snapshot.mode === GameMode.Ctf && (
            roleContext.role === VirtualMoveRole.InterceptEnemyCarrier
            || roleContext.role === VirtualMoveRole.BaseDefender
            || roleContext.role === VirtualMoveRole.EscortOwnCarrier
        )) {
            const corridorDistance = this.distanceToCorridor(player.state.position, objectiveTarget, player.state.spawn);
            if (corridorDistance <= LOCAL_BLOCKAGE_HOLD_INTERCEPT_DISTANCE) {
                return true;
            }
        }

        if (blockedCoord && this.manhattanDistance(player.state.position, blockedCoord) === 1 && this.isPotentialChokePoint(sessionState, player.state.position)) {
            return true;
        }

        return this.isPotentialChokePoint(sessionState, player.state.position)
            && this.manhattanDistance(player.state.position, objectiveTarget) <= 2;
    }

    private tryMoveStep(sessionState: SessionEntry, playerId: PlayerId, step: GridCoord): PartySnapshot | null {
        const movedSnapshot = this.callbacks.movePlayer(sessionState.snapshot.id, playerId, step, false, NO_OP_LOGGER);
        if (movedSnapshot) {
            return movedSnapshot;
        }

        this.recordBlockedMoveAttempt(sessionState, playerId, step);
        return null;
    }

    private executeRecoveryTurn(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
    ): PartySnapshot {
        const playerId = player.attributes.id;
        const { snapshot } = sessionState;
        const immediateAttack = this.tryAttackAdjacentOpponent(snapshot, player);
        if (immediateAttack) {
            this.resetObjectiveTracking(sessionState, playerId);
            return immediateAttack;
        }

        const recoveryDestination = this.selectRecoveryDestination(sessionState, player, reachablePathing);
        if (!recoveryDestination) {
            const fallbackSnapshot = this.handleBlockedVirtualTurn(
                sessionState,
                playerId,
                reachablePathing,
                {
                    objectiveKey: RECOVERY_OBJECTIVE_KEY,
                    objectiveTarget: null,
                    reason: 'recovery',
                },
            );
            this.recordOutcomeForObjective(
                sessionState,
                playerId,
                {
                    objectiveKey: RECOVERY_OBJECTIVE_KEY,
                    startPosition: { ...player.state.position },
                    startActionLeft: player.state.actionLeft,
                },
                fallbackSnapshot,
            );
            return fallbackSnapshot;
        }

        return this.moveVirtualPlayerAlongPath(sessionState, playerId, recoveryDestination, reachablePathing, RECOVERY_OBJECTIVE_KEY);
    }

    private selectRecoveryDestination(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
    ): GridCoord | null {
        const currentKey = this.coordKey(player.state.position);
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, player.attributes.id);
        const excludedKeys = new Set<string>([currentKey]);

        // Recovery rule 1: avoid immediately bouncing back to the previous tile when possible.
        if (stuckState.previousPositionKey) {
            excludedKeys.add(stuckState.previousPositionKey);
        }

        // Recovery rule 2: avoid the tile that repeatedly failed as a move target.
        if (stuckState.lastBlockedTileKey) {
            excludedKeys.add(stuckState.lastBlockedTileKey);
        }

        const reachable = getReachableDestinations(reachablePathing);
        const filtered = reachable.filter((coord) => !excludedKeys.has(this.coordKey(coord)));
        const candidates = (filtered.length > 0 ? filtered : reachable).filter((coord) => this.coordKey(coord) !== currentKey);
        if (!candidates.length) {
            return null;
        }

        candidates.sort((left, right) => {
            const leftCost = reachablePathing.travelCostByCoord.get(this.coordKey(left)) ?? Number.NEGATIVE_INFINITY;
            const rightCost = reachablePathing.travelCostByCoord.get(this.coordKey(right)) ?? Number.NEGATIVE_INFINITY;
            return rightCost - leftCost || left.row - right.row || left.col - right.col;
        });
        return candidates[0] ?? null;
    }

    private buildMoveIntents(sessionState: SessionEntry): Map<PlayerId, VirtualMoveIntent> {
        const intents = new Map<PlayerId, VirtualMoveIntent>();
        for (const player of sessionState.snapshot.players) {
            if (player.state.abandoned || !isVirtualPlayer(player)) {
                continue;
            }

            intents.set(player.attributes.id, this.createMoveIntent(sessionState, player));
        }

        return intents;
    }

    private createMoveIntent(sessionState: SessionEntry, player: PartyPlayer): VirtualMoveIntent {
        const playerId = player.attributes.id;
        const profile = getVirtualProfile(player);
        const roleContext = this.classifyMoveRole(sessionState, player);
        const priorityByRole = sessionState.snapshot.mode === GameMode.Ctf ? CTF_PRIORITY_BY_ROLE : FFA_PRIORITY_BY_ROLE;
        const priority = priorityByRole[roleContext.role];
        const reachablePathing = getReachablePathing(sessionState, player);
        const planningOptions = this.buildDynamicPlanningOptions(sessionState, player);
        const destination = this.selectIntentDestination({
            sessionState,
            player,
            profile,
            role: roleContext.role,
            objectiveTarget: roleContext.objectiveTarget,
            objectiveTargetPlayerId: roleContext.objectiveTargetPlayerId,
            reachablePathing,
            planningOptions,
        }) ?? selectExplorationDestination(player.state.position, reachablePathing);
        const primaryPath = destination ? buildPathToDestination(destination, reachablePathing) : [];
        const primaryStep = primaryPath[0] ?? null;

        const secondaryDestination = this.chooseBestReachableTile(
            sessionState,
            player,
            reachablePathing,
            {
                objectiveKey: `reservation:${roleContext.role}:${playerId}`,
                objectiveTarget: roleContext.objectiveTarget ?? destination ?? null,
                objectiveTargetPlayerId: roleContext.objectiveTargetPlayerId,
                reason: 'blocked-step',
                planningOptions,
            },
        );
        const secondaryPath = secondaryDestination ? buildPathToDestination(secondaryDestination, reachablePathing) : [];
        const secondaryStepCandidate = secondaryPath[0] ?? null;
        const secondaryStep = secondaryStepCandidate && (!primaryStep || !this.sameCoord(primaryStep, secondaryStepCandidate))
            ? secondaryStepCandidate
            : null;

        return {
            playerId,
            role: roleContext.role,
            priority,
            objectiveTarget: roleContext.objectiveTarget,
            objectiveTargetPlayerId: roleContext.objectiveTargetPlayerId,
            primaryStep,
            secondaryStep,
            holdAllowed: true,
        };
    }

    private classifyMoveRole(
        sessionState: SessionEntry,
        player: PartyPlayer,
    ): { role: VirtualMoveRole; objectiveTarget: GridCoord | null; objectiveTargetPlayerId?: PlayerId } {
        const { snapshot } = sessionState;
        const profile = getVirtualProfile(player);

        if (snapshot.mode === GameMode.Ctf) {
            if (player.state.carriedFlag) {
                return {
                    role: VirtualMoveRole.FlagCarrierReturn,
                    objectiveTarget: player.state.spawn,
                };
            }

            const enemyFlagHolder = getEnemyFlagHolder(snapshot, player);
            if (enemyFlagHolder) {
                return {
                    role: VirtualMoveRole.InterceptEnemyCarrier,
                    objectiveTarget: enemyFlagHolder.state.position,
                    objectiveTargetPlayerId: enemyFlagHolder.attributes.id,
                };
            }

            const alliedCarrier = this.getAlliedFlagCarrier(snapshot, player);
            if (alliedCarrier && this.manhattanDistance(player.state.position, alliedCarrier.state.position) <= 2) {
                return {
                    role: VirtualMoveRole.EscortOwnCarrier,
                    objectiveTarget: alliedCarrier.state.position,
                    objectiveTargetPlayerId: alliedCarrier.attributes.id,
                };
            }

            if (profile === 'defensive') {
                return {
                    role: VirtualMoveRole.BaseDefender,
                    objectiveTarget: player.state.spawn,
                };
            }

            return {
                role: VirtualMoveRole.GeneralAttacker,
                objectiveTarget: snapshot.flag ?? null,
            };
        }

        if (profile === 'aggressive') {
            const opponents = getOpponents(snapshot, player);
            const [nearestOpponent] = [...opponents].sort((left, right) =>
                this.manhattanDistance(player.state.position, left.state.position)
                - this.manhattanDistance(player.state.position, right.state.position)
                || left.attributes.id.localeCompare(right.attributes.id),
            );
            return {
                role: VirtualMoveRole.GeneralAttacker,
                objectiveTarget: nearestOpponent?.state.position ?? null,
                objectiveTargetPlayerId: nearestOpponent?.attributes.id,
            };
        }

        return {
            role: VirtualMoveRole.Roamer,
            objectiveTarget: null,
        };
    }

    private selectIntentDestination(context: IntentDestinationContext): GridCoord | null {
        switch (context.role) {
            case VirtualMoveRole.FlagCarrierReturn:
                return this.selectDestinationTowardIntentTargets(context, [context.player.state.spawn], true);
            case VirtualMoveRole.InterceptEnemyCarrier:
                return this.selectInterceptEnemyCarrierDestination(context);
            case VirtualMoveRole.EscortOwnCarrier:
                return context.objectiveTarget
                    ? this.selectDestinationTowardIntentTargets(context, [context.objectiveTarget], true)
                    : null;
            case VirtualMoveRole.BaseDefender:
                return this.selectDestinationTowardIntentTargets(context, [context.player.state.spawn], true);
            case VirtualMoveRole.GeneralAttacker:
            case VirtualMoveRole.Roamer:
                return this.selectGeneralPurposeIntentDestination(context);
            default:
                return null;
        }
    }

    private selectDestinationTowardIntentTargets(
        context: IntentDestinationContext,
        targets: GridCoord[],
        allowOccupiedTargets: boolean,
    ): GridCoord | null {
        return selectDestinationTowardTargets(
            context.sessionState,
            context.player,
            context.reachablePathing,
            targets,
            { allowOccupiedTargets, planningOptions: context.planningOptions },
        );
    }

    private selectInterceptEnemyCarrierDestination(context: IntentDestinationContext): GridCoord | null {
        const targetPlayer = context.objectiveTargetPlayerId
            ? context.sessionState.snapshot.players.find((candidate) =>
                candidate.attributes.id === context.objectiveTargetPlayerId && !candidate.state.abandoned)
            : null;
        if (targetPlayer) {
            const aggressiveIntercept = selectAggressiveDestination(
                context.sessionState,
                context.player,
                context.reachablePathing,
                [targetPlayer],
                context.planningOptions,
            );
            if (aggressiveIntercept) {
                return aggressiveIntercept;
            }
        }

        return context.objectiveTarget
            ? this.selectDestinationTowardIntentTargets(context, [context.objectiveTarget], false)
            : null;
    }

    private selectGeneralPurposeIntentDestination(context: IntentDestinationContext): GridCoord | null {
        const ctfObjectiveDestination = this.selectCtfObjectiveIntentDestination(context);
        if (ctfObjectiveDestination) {
            return ctfObjectiveDestination;
        }

        const strategicDestination = context.profile === 'defensive'
            ? selectDefensiveDestination(
                context.sessionState,
                context.player,
                context.reachablePathing,
                context.planningOptions,
            )
            : selectAggressiveDestination(
                context.sessionState,
                context.player,
                context.reachablePathing,
                undefined,
                context.planningOptions,
            );
        if (strategicDestination) {
            return strategicDestination;
        }

        const objectiveFallbackDestination = context.objectiveTarget
            ? this.selectDestinationTowardIntentTargets(
                context,
                [context.objectiveTarget],
                context.sessionState.snapshot.mode === GameMode.Ctf,
            )
            : null;
        if (objectiveFallbackDestination) {
            return objectiveFallbackDestination;
        }

        const doorFallbackDestination = this.selectDestinationTowardIntentTargets(
            context,
            getClosedDoorApproachTargets(context.sessionState),
            false,
        );
        if (doorFallbackDestination) {
            return doorFallbackDestination;
        }

        return this.selectDestinationTowardIntentTargets(
            context,
            getBeneficialObjectTargets(context.sessionState.snapshot, context.player, context.profile),
            false,
        );
    }

    private selectCtfObjectiveIntentDestination(context: IntentDestinationContext): GridCoord | null {
        if (context.sessionState.snapshot.mode !== GameMode.Ctf || !context.objectiveTarget) {
            return null;
        }

        const objectiveDestination = this.selectDestinationTowardIntentTargets(
            context,
            [context.objectiveTarget],
            true,
        );
        if (objectiveDestination) {
            return objectiveDestination;
        }

        return this.selectDestinationTowardIntentTargets(
            context,
            getClosedDoorApproachTargets(context.sessionState),
            false,
        );
    }

    private resolveReservations(
        sessionState: SessionEntry,
        intentsByPlayerId: Map<PlayerId, VirtualMoveIntent>,
    ): ReservationResolution {
        const reservedStepByPlayerId = new Map<PlayerId, GridCoord>();
        const holdPlayerIds = new Set<PlayerId>();
        const reservedTiles = new Set<string>();
        const playersById = new Map(
            sessionState.snapshot.players.map((player) => [player.attributes.id, player] as const),
        );

        const orderedIntents = [...intentsByPlayerId.values()].sort((left, right) => {
            if (left.priority !== right.priority) {
                return right.priority - left.priority;
            }

            const turnDistanceLeft = this.getTurnOrderDistance(sessionState.snapshot, left.playerId);
            const turnDistanceRight = this.getTurnOrderDistance(sessionState.snapshot, right.playerId);
            if (turnDistanceLeft !== turnDistanceRight) {
                return turnDistanceLeft - turnDistanceRight;
            }

            const leftPlayer = playersById.get(left.playerId);
            const rightPlayer = playersById.get(right.playerId);
            const movementDiff = (rightPlayer?.state.movementLeft ?? 0) - (leftPlayer?.state.movementLeft ?? 0);
            if (movementDiff !== 0) {
                return movementDiff;
            }

            const actionDiff = (rightPlayer?.state.actionLeft ?? 0) - (leftPlayer?.state.actionLeft ?? 0);
            if (actionDiff !== 0) {
                return actionDiff;
            }

            return left.playerId.localeCompare(right.playerId);
        });

        for (const intent of orderedIntents) {
            const reservationCandidates = [intent.primaryStep, intent.secondaryStep]
                .filter((candidate): candidate is GridCoord => !!candidate)
                .filter((candidate, index, all) =>
                    all.findIndex((probe) => this.sameCoord(probe, candidate)) === index);

            let reservedStep: GridCoord | null = null;
            for (const candidate of reservationCandidates) {
                if (!this.canReserveStep(sessionState, intent.playerId, candidate, reservedTiles)) {
                    continue;
                }

                reservedStep = candidate;
                break;
            }

            if (reservedStep) {
                reservedStepByPlayerId.set(intent.playerId, reservedStep);
                reservedTiles.add(this.coordKey(reservedStep));
            } else if (intent.holdAllowed) {
                holdPlayerIds.add(intent.playerId);
            }
        }

        return {
            intentsByPlayerId,
            reservedStepByPlayerId,
            holdPlayerIds,
            reservedTileKeys: reservedTiles,
        };
    }

    private buildDynamicPlanningOptions(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reservation?: ReservationResolution,
        objectiveTarget?: GridCoord | null,
    ): PathPlanningOptions {
        const reservedTileKeys = reservation
            ? this.buildReservedTileKeysForPlanning(player.attributes.id, reservation)
            : new Set<string>();
        const intendedTileKeys = reservation
            ? this.buildIntendedTileKeysForPlanning(player.attributes.id, reservation)
            : new Set<string>();
        const congestionCostByCoord = this.buildCongestionCostByCoord(
            sessionState,
            player,
            reservedTileKeys,
            intendedTileKeys,
            objectiveTarget ?? null,
        );

        const options: PathPlanningOptions = {};
        if (reservedTileKeys.size > 0) {
            options.reservedTileKeys = reservedTileKeys;
        }
        if (congestionCostByCoord.size > 0) {
            options.congestionCostByCoord = congestionCostByCoord;
        }

        return options;
    }

    private buildReservedTileKeysForPlanning(
        playerId: PlayerId,
        reservation: ReservationResolution,
    ): Set<string> {
        const reservedTileKeys = new Set(reservation.reservedTileKeys);
        const ownReservedStep = reservation.reservedStepByPlayerId.get(playerId);
        if (ownReservedStep) {
            reservedTileKeys.delete(this.coordKey(ownReservedStep));
        }

        return reservedTileKeys;
    }

    private buildIntendedTileKeysForPlanning(
        playerId: PlayerId,
        reservation: ReservationResolution,
    ): Set<string> {
        const intendedTileKeys = new Set<string>();
        for (const intent of reservation.intentsByPlayerId.values()) {
            if (intent.playerId === playerId) {
                continue;
            }

            for (const candidate of [intent.primaryStep, intent.secondaryStep]) {
                if (!candidate) {
                    continue;
                }

                intendedTileKeys.add(this.coordKey(candidate));
            }
        }

        return intendedTileKeys;
    }

    private buildCongestionCostByCoord(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reservedTileKeys: Set<string>,
        intendedTileKeys: Set<string>,
        objectiveTarget: GridCoord | null,
    ): Map<string, number> {
        const congestionCostByCoord = new Map<string, number>();
        const allies = this.getAllies(sessionState.snapshot, player);
        const recentOccupancyPressureByTile = this.buildRecentOccupancyPressureByTile(sessionState);
        const objectiveDistanceByCoord = objectiveTarget
            ? getStepDistanceMapToTargetPositions(
                sessionState,
                [objectiveTarget],
                player.attributes.id,
                true,
                { reservedTileKeys },
            )
            : null;
        const currentObjectiveDistance = objectiveDistanceByCoord?.get(this.coordKey(player.state.position)) ?? Number.POSITIVE_INFINITY;

        for (let col = 0; col < sessionState.grid.length; col++) {
            const column = sessionState.grid[col];
            for (let row = 0; row < column.length; row++) {
                const coord = { row, col };
                if (!this.isCongestionCostCandidateTile(sessionState, coord)) {
                    continue;
                }

                const coordKey = this.coordKey(coord);
                const allyPressure = this.computeCongestionAllyPressure(coord, allies);
                const reservationPressure = this.computeCongestionReservationPressure(coord, reservedTileKeys, intendedTileKeys);
                const recentOccupancyPressure = recentOccupancyPressureByTile.get(coordKey) ?? 0;
                const corridorPressure = this.computeCongestionCorridorPressure(sessionState, coord, allies);
                const rawCongestionCost = (
                    allyPressure * CONGESTION_ALLY_ADJACENT_WEIGHT
                    + reservationPressure * CONGESTION_RESERVED_TILE_WEIGHT
                    + recentOccupancyPressure * CONGESTION_RECENT_OCCUPANCY_WEIGHT
                    + corridorPressure * CONGESTION_CORRIDOR_PRESSURE_WEIGHT
                );

                let objectiveRelief = 0;
                if (objectiveDistanceByCoord) {
                    const tileDistance = objectiveDistanceByCoord.get(coordKey) ?? Number.POSITIVE_INFINITY;
                    if (Number.isFinite(tileDistance) && Number.isFinite(currentObjectiveDistance)) {
                        const progressDelta = currentObjectiveDistance - tileDistance;
                        if (progressDelta > 0) {
                            objectiveRelief = Math.min(CONGESTION_PROGRESSION_RELIEF, progressDelta * CONGESTION_OBJECTIVE_RELIEF_STEP);
                        }
                    }
                }

                const congestionCost = this.clamp(rawCongestionCost - objectiveRelief, 0, CONGESTION_MAX_TILE_COST);
                if (congestionCost > 0) {
                    congestionCostByCoord.set(coordKey, congestionCost);
                }
            }
        }

        return congestionCostByCoord;
    }

    private buildRecentOccupancyPressureByTile(sessionState: SessionEntry): Map<string, number> {
        const pressureByTile = new Map<string, number>();
        const stuckStateByPlayerId = sessionState.virtualStuckStateByPlayerId ?? new Map<PlayerId, VirtualPlayerStuckState>();
        for (const player of sessionState.snapshot.players) {
            if (player.state.abandoned) {
                continue;
            }

            const tileKey = this.coordKey(player.state.position);
            let pressure = 0;
            const stuckState = stuckStateByPlayerId.get(player.attributes.id);
            if (stuckState) {
                pressure += Math.min(2, stuckState.turnsOnSameTileWithSameObjective * CONGESTION_STUCK_TILE_WEIGHT);
                pressure += Math.min(1, stuckState.twoTileOscillationCount * CONGESTION_OSCILLATION_WEIGHT);
            }

            const lastVirtualPosition = sessionState.lastVirtualMoveByPlayerId.get(player.attributes.id);
            if (lastVirtualPosition && this.sameCoord(lastVirtualPosition, player.state.position)) {
                pressure += CONGESTION_RECENT_POSITION_WEIGHT;
            }

            if (pressure > 0) {
                pressureByTile.set(tileKey, (pressureByTile.get(tileKey) ?? 0) + pressure);
            }
        }

        return pressureByTile;
    }

    private isCongestionCostCandidateTile(sessionState: SessionEntry, coord: GridCoord): boolean {
        const tileType = getTileTypeAt(sessionState.grid, coord.row, coord.col);
        return tileType === TILE_DOOR_CLOSED_ID || isPassableTile(sessionState.grid, coord.row, coord.col);
    }

    private computeCongestionAllyPressure(coord: GridCoord, allies: PartyPlayer[]): number {
        let pressure = 0;
        for (const ally of allies) {
            const distance = this.manhattanDistance(coord, ally.state.position);
            if (distance === 1) {
                pressure += 1;
            } else if (distance === 2) {
                pressure += CONGESTION_ALLY_NEAR_WEIGHT;
            }
        }
        return pressure;
    }

    private computeCongestionReservationPressure(
        coord: GridCoord,
        reservedTileKeys: Set<string>,
        intendedTileKeys: Set<string>,
    ): number {
        const coordKey = this.coordKey(coord);
        let pressure = 0;
        if (reservedTileKeys.has(coordKey)) {
            pressure += 1;
        }
        if (intendedTileKeys.has(coordKey)) {
            pressure += CONGESTION_INTENDED_TILE_WEIGHT;
        }

        for (const direction of CARDINAL_DIRECTIONS) {
            const neighbor = { row: coord.row + direction.row, col: coord.col + direction.col };
            const neighborKey = this.coordKey(neighbor);
            if (reservedTileKeys.has(neighborKey)) {
                pressure += CONGESTION_RESERVED_NEAR_WEIGHT;
            } else if (intendedTileKeys.has(neighborKey)) {
                pressure += CONGESTION_INTENDED_NEAR_WEIGHT;
            }
        }

        return pressure;
    }

    private computeCongestionCorridorPressure(
        sessionState: SessionEntry,
        coord: GridCoord,
        allies: PartyPlayer[],
    ): number {
        const exitCount = CARDINAL_DIRECTIONS.reduce((count, direction) => {
            const neighbor = { row: coord.row + direction.row, col: coord.col + direction.col };
            const tileType = getTileTypeAt(sessionState.grid, neighbor.row, neighbor.col);
            const isHeuristicExit = tileType === TILE_DOOR_CLOSED_ID || isPassableTile(sessionState.grid, neighbor.row, neighbor.col);
            return count + (isHeuristicExit ? 1 : 0);
        }, 0);
        if (exitCount > 2) {
            return 0;
        }

        const adjacentAllyCount = allies.reduce((count, ally) =>
            count + (this.manhattanDistance(coord, ally.state.position) === 1 ? 1 : 0), 0);
        return this.clamp(
            ((CORRIDOR_EXIT_BASELINE - exitCount) / CORRIDOR_EXIT_DIVISOR) + (adjacentAllyCount * CORRIDOR_ADJACENT_ALLY_WEIGHT),
            0,
            CORRIDOR_EXIT_MAX,
        );
    }

    private canReserveStep(
        sessionState: SessionEntry,
        playerId: PlayerId,
        candidate: GridCoord,
        reservedTiles: Set<string>,
    ): boolean {
        const player = sessionState.snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player) {
            return false;
        }

        const candidateKey = this.coordKey(candidate);
        if (reservedTiles.has(candidateKey)) {
            return false;
        }

        if (this.manhattanDistance(player.state.position, candidate) !== 1) {
            return false;
        }

        if (!isPassableTile(sessionState.grid, candidate.row, candidate.col)) {
            return false;
        }

        const occupiedByOtherPlayer = sessionState.snapshot.players.some((candidatePlayer) =>
            candidatePlayer.attributes.id !== playerId
            && !candidatePlayer.state.abandoned
            && this.sameCoord(candidatePlayer.state.position, candidate),
        );
        return !occupiedByOtherPlayer;
    }

    private isStepCurrentlyLegal(sessionState: SessionEntry, playerId: PlayerId, step: GridCoord): boolean {
        return this.canReserveStep(sessionState, playerId, step, new Set<string>());
    }

    private shouldUseReservedStepOverride(
        sessionState: SessionEntry,
        reservationResolution: ReservationResolution,
        playerId: PlayerId,
        plannedStep: GridCoord,
        reservedStep: GridCoord,
    ): boolean {
        if (this.sameCoord(plannedStep, reservedStep)) {
            return true;
        }

        const plannedStepReservedByOther = this.isStepReservedByOtherPlayer(reservationResolution, playerId, plannedStep);
        if (plannedStepReservedByOther) {
            return true;
        }

        return !this.isStepCurrentlyLegal(sessionState, playerId, plannedStep);
    }

    private isStepReservedByOtherPlayer(
        reservationResolution: ReservationResolution,
        playerId: PlayerId,
        step: GridCoord,
    ): boolean {
        return [...reservationResolution.reservedStepByPlayerId.entries()].some(([otherPlayerId, otherStep]) =>
            otherPlayerId !== playerId && this.sameCoord(otherStep, step),
        );
    }

    private getTurnOrderDistance(snapshot: PartySnapshot, playerId: PlayerId): number {
        const orderIndex = snapshot.turn.order.findIndex((candidateId) => candidateId === playerId);
        if (orderIndex < 0 || snapshot.turn.order.length <= 0) {
            return Number.MAX_SAFE_INTEGER;
        }

        return (orderIndex - snapshot.turn.currentIndex + snapshot.turn.order.length) % snapshot.turn.order.length;
    }

    private getAlliedFlagCarrier(snapshot: PartySnapshot, player: PartyPlayer): PartyPlayer | null {
        if (snapshot.mode !== GameMode.Ctf || !player.state.team) {
            return null;
        }

        return snapshot.players.find((candidate) =>
            candidate.attributes.id !== player.attributes.id
            && !candidate.state.abandoned
            && candidate.state.team === player.state.team
            && !!candidate.state.carriedFlag,
        ) ?? null;
    }

    private chooseBestReachableTile(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
    ): GridCoord | null {
        const [bestReachableTile] = this.scoreReachableTiles(sessionState, player, reachablePathing, fallbackContext);
        return bestReachableTile?.coord ?? null;
    }

    private scoreReachableTiles(
        sessionState: SessionEntry,
        player: PartyPlayer,
        reachablePathing: ReachablePathingState,
        fallbackContext: ReachableFallbackContext,
    ): ReachableTileScore[] {
        const reachableTiles = getReachableDestinations(reachablePathing)
            .filter((coord) => !this.sameCoord(coord, player.state.position));
        if (!reachableTiles.length) {
            return [];
        }

        const { snapshot } = sessionState;
        const playerId = player.attributes.id;
        const profile = getVirtualProfile(player);
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, playerId);
        const currentPositionKey = this.coordKey(player.state.position);
        const opponents = getOpponents(snapshot, player);
        const allies = this.getAllies(snapshot, player);
        const roleContext = this.classifyMoveRole(sessionState, player);
        const objectiveTarget = this.resolveFallbackObjectiveTarget(sessionState, player, fallbackContext);
        const planningOptions = fallbackContext.planningOptions;
        const congestionCostByCoord = planningOptions?.congestionCostByCoord;

        const objectiveDistanceByCoord = objectiveTarget
            ? getStepDistanceMapToTargetPositions(
                sessionState,
                [objectiveTarget],
                playerId,
                true,
                planningOptions,
            )
            : null;
        const currentObjectiveDistance = objectiveDistanceByCoord?.get(currentPositionKey) ?? Number.POSITIVE_INFINITY;

        const opponentDistanceByCoord = !objectiveTarget && opponents.length > 0
            ? getStepDistanceMapToTargetPositions(
                sessionState,
                opponents.map((opponent) => opponent.state.position),
                playerId,
                true,
                planningOptions,
            )
            : null;
        const currentOpponentDistance = opponentDistanceByCoord?.get(currentPositionKey) ?? Number.POSITIVE_INFINITY;

        return reachableTiles
            .map((coord) => {
                const coordKey = this.coordKey(coord);
                const travelCost = reachablePathing.travelCostByCoord.get(coordKey) ?? Number.POSITIVE_INFINITY;

                let progressDelta = 0;
                if (objectiveDistanceByCoord) {
                    const tileObjectiveDistance = objectiveDistanceByCoord.get(coordKey) ?? Number.POSITIVE_INFINITY;
                    if (Number.isFinite(tileObjectiveDistance) && Number.isFinite(currentObjectiveDistance)) {
                        progressDelta = currentObjectiveDistance - tileObjectiveDistance;
                    }
                } else if (opponentDistanceByCoord) {
                    const tileOpponentDistance = opponentDistanceByCoord.get(coordKey) ?? Number.POSITIVE_INFINITY;
                    if (Number.isFinite(tileOpponentDistance) && Number.isFinite(currentOpponentDistance)) {
                        progressDelta = profile === 'defensive'
                            ? tileOpponentDistance - currentOpponentDistance
                            : currentOpponentDistance - tileOpponentDistance;
                    }
                }

                const progressScore = this.clamp(progressDelta, -REACHABLE_COMPONENT_CLAMP, REACHABLE_COMPONENT_CLAMP)
                    * REACHABLE_PROGRESS_WEIGHT;
                const terrainScore = Number.isFinite(travelCost) ? -travelCost * REACHABLE_TERRAIN_WEIGHT : Number.NEGATIVE_INFINITY;
                const congestionScore = this.computeReachableCongestionScore(coord, allies, congestionCostByCoord);
                const trafficPriorityScore = this.computeRoleTrafficPriorityScore(sessionState, player, coord, roleContext.role);
                const dangerScore = this.computeReachableDangerScore(coord, opponents, profile);
                const tacticalScore = this.computeReachableTacticalScore(sessionState, player, coord);
                const antiOscillationPenalty = this.computeAntiOscillationPenalty(sessionState, playerId, coord, stuckState);
                const totalScore = progressScore + terrainScore + congestionScore + trafficPriorityScore + dangerScore + tacticalScore + antiOscillationPenalty;

                return {
                    coord,
                    totalScore,
                    progressScore,
                    terrainScore,
                    congestionScore,
                    trafficPriorityScore,
                    dangerScore,
                    tacticalScore,
                    antiOscillationPenalty,
                    travelCost,
                };
            })
            .filter((candidate) => Number.isFinite(candidate.totalScore))
            .sort((left, right) =>
                right.totalScore - left.totalScore
                || right.progressScore - left.progressScore
                || right.tacticalScore - left.tacticalScore
                || left.travelCost - right.travelCost
                || left.coord.row - right.coord.row
                || left.coord.col - right.coord.col,
            );
    }

    private computeReachableCongestionScore(
        coord: GridCoord,
        allies: PartyPlayer[],
        congestionCostByCoord: Map<string, number> | undefined,
    ): number {
        let adjacentAllies = 0;
        let nearbyAllies = 0;

        for (const ally of allies) {
            const distance = this.manhattanDistance(coord, ally.state.position);
            if (distance === 1) {
                adjacentAllies += 1;
            } else if (distance === 2) {
                nearbyAllies += 1;
            }
        }

        const dynamicCongestionCost = congestionCostByCoord?.get(this.coordKey(coord)) ?? 0;
        return -(
            adjacentAllies * REACHABLE_CONGESTION_ADJACENT_WEIGHT
            + nearbyAllies * REACHABLE_CONGESTION_NEAR_WEIGHT
            + dynamicCongestionCost
        );
    }

    private computeRoleTrafficPriorityScore(
        sessionState: SessionEntry,
        player: PartyPlayer,
        coord: GridCoord,
        role: VirtualMoveRole,
    ): number {
        if (sessionState.snapshot.mode !== GameMode.Ctf || !player.state.team) {
            return 0;
        }

        const ownPriority = CTF_PRIORITY_BY_ROLE[role];
        const alliedPriorities = sessionState.snapshot.players
            .filter((candidate) =>
                candidate.attributes.id !== player.attributes.id
                && !candidate.state.abandoned
                && candidate.state.team === player.state.team)
            .map((ally) => {
                const allyRole = this.classifyMoveRole(sessionState, ally).role;
                return {
                    ally,
                    priority: CTF_PRIORITY_BY_ROLE[allyRole],
                    role: allyRole,
                };
            })
            .filter((allyContext) => allyContext.priority > ownPriority);
        if (!alliedPriorities.length) {
            return 0;
        }

        return alliedPriorities.reduce((score, allyContext) => {
            const blockingDistance = this.manhattanDistance(coord, allyContext.ally.state.position);
            if (blockingDistance > 2) {
                return score;
            }

            if (allyContext.role === VirtualMoveRole.FlagCarrierReturn || allyContext.role === VirtualMoveRole.InterceptEnemyCarrier) {
                return score - (TRAFFIC_PRIORITY_CRITICAL_DISTANCE_BASE - blockingDistance) * TRAFFIC_PRIORITY_CRITICAL_WEIGHT;
            }

            return score - (TRAFFIC_PRIORITY_CRITICAL_DISTANCE_BASE - blockingDistance) * TRAFFIC_PRIORITY_STANDARD_WEIGHT;
        }, 0);
    }

    private computeReachableDangerScore(
        coord: GridCoord,
        opponents: PartyPlayer[],
        profile: VirtualPlayerProfile,
    ): number {
        let adjacentOpponents = 0;
        let nearbyOpponents = 0;

        for (const opponent of opponents) {
            const distance = this.manhattanDistance(coord, opponent.state.position);
            if (distance === 1) {
                adjacentOpponents += opponent.state.actionLeft > 0 ? 2 : 1;
            } else if (distance === 2) {
                nearbyOpponents += 1;
            }
        }

        const riskProfileMultiplier = profile === 'defensive' ? DEFENSIVE_RISK_MULTIPLIER : 1;
        return -(
            (adjacentOpponents * REACHABLE_DANGER_ADJACENT_WEIGHT)
            + (nearbyOpponents * REACHABLE_DANGER_NEAR_WEIGHT)
        ) * riskProfileMultiplier;
    }

    private computeReachableTacticalScore(
        sessionState: SessionEntry,
        player: PartyPlayer,
        coord: GridCoord,
    ): number {
        let score = 0;

        const adjacentClosedDoors = CARDINAL_DIRECTIONS.reduce((count, direction) => {
            const candidate = { row: coord.row + direction.row, col: coord.col + direction.col };
            return count + (getTileTypeAt(sessionState.grid, candidate.row, candidate.col) === TILE_DOOR_CLOSED_ID ? 1 : 0);
        }, 0);
        score += adjacentClosedDoors * REACHABLE_TACTICAL_DOOR_WEIGHT;

        const beneficialSanctuaryAdjacency = this.countAdjacentBeneficialSanctuaries(sessionState, player, coord);
        score += beneficialSanctuaryAdjacency * REACHABLE_TACTICAL_SANCTUARY_WEIGHT;

        if (this.isPotentialChokePoint(sessionState, coord)) {
            score += REACHABLE_TACTICAL_CHOKE_WEIGHT;
        }

        score += this.computeCtfLaneAndEscortScore(sessionState, player, coord);
        return score;
    }

    private computeAntiOscillationPenalty(
        sessionState: SessionEntry,
        playerId: PlayerId,
        coord: GridCoord,
        stuckState: VirtualPlayerStuckState,
    ): number {
        const coordKey = this.coordKey(coord);
        let penalty = 0;

        if (stuckState.previousPositionKey && coordKey === stuckState.previousPositionKey) {
            penalty -= REACHABLE_OSCILLATION_BACKTRACK_PENALTY;
        }

        const recentTile = sessionState.lastVirtualMoveByPlayerId.get(playerId);
        if (recentTile && coordKey === this.coordKey(recentTile)) {
            penalty -= REACHABLE_OSCILLATION_RECENT_PENALTY;
        }

        if (stuckState.lastBlockedTileKey && coordKey === stuckState.lastBlockedTileKey) {
            penalty -= REACHABLE_OSCILLATION_BLOCKED_TILE_PENALTY;
        }

        if (stuckState.lastPositionKey && coordKey === stuckState.lastPositionKey) {
            penalty -= REACHABLE_OSCILLATION_LAST_TILE_PENALTY;
        }

        for (let index = stuckState.recentPositionKeys.length - 1; index >= 0; index--) {
            const recentKey = stuckState.recentPositionKeys[index];
            if (recentKey !== coordKey) {
                continue;
            }

            const recency = stuckState.recentPositionKeys.length - index;
            penalty -= (RECENT_POSITION_MEMORY - recency + 1) * ANTI_OSCILLATION_RECENT_WEIGHT * ANTI_OSCILLATION_RECENCY_WEIGHT;
            break;
        }

        const commitment = sessionState.virtualRouteCommitmentByPlayerId?.get(playerId);
        if (commitment && commitment.turnsRemaining > 0 && commitment.destinationKey !== coordKey) {
            penalty -= ANTI_OSCILLATION_COMMITMENT_BREAK_PENALTY;
        }

        return penalty;
    }

    private resolveFallbackObjectiveTarget(
        sessionState: SessionEntry,
        player: PartyPlayer,
        fallbackContext: ReachableFallbackContext,
    ): GridCoord | null {
        if (fallbackContext.objectiveTarget) {
            return fallbackContext.objectiveTarget;
        }

        if (fallbackContext.objectiveTargetPlayerId) {
            const objectiveTargetPlayer = sessionState.snapshot.players.find(
                (candidate) => candidate.attributes.id === fallbackContext.objectiveTargetPlayerId && !candidate.state.abandoned,
            );
            if (objectiveTargetPlayer) {
                return objectiveTargetPlayer.state.position;
            }
        }

        if (sessionState.snapshot.mode === GameMode.Ctf) {
            if (player.state.carriedFlag) {
                return player.state.spawn;
            }

            const enemyFlagHolder = getEnemyFlagHolder(sessionState.snapshot, player);
            if (enemyFlagHolder) {
                return enemyFlagHolder.state.position;
            }

            if (sessionState.snapshot.flag) {
                return sessionState.snapshot.flag;
            }
        }

        const opponents = getOpponents(sessionState.snapshot, player);
        if (!opponents.length) {
            return null;
        }

        const [nearestOpponent] = [...opponents].sort((left, right) =>
            this.manhattanDistance(player.state.position, left.state.position)
            - this.manhattanDistance(player.state.position, right.state.position)
            || left.attributes.id.localeCompare(right.attributes.id),
        );
        return nearestOpponent?.state.position ?? null;
    }

    private getAllies(snapshot: PartySnapshot, player: PartyPlayer): PartyPlayer[] {
        if (snapshot.mode !== GameMode.Ctf || !player.state.team) {
            return [];
        }

        return snapshot.players.filter((candidate) =>
            candidate.attributes.id !== player.attributes.id
            && !candidate.state.abandoned
            && candidate.state.team === player.state.team,
        );
    }

    private areAlliesInCtf(snapshot: PartySnapshot, left: PartyPlayer, right: PartyPlayer): boolean {
        return snapshot.mode === GameMode.Ctf
            && !!left.state.team
            && !!right.state.team
            && left.state.team === right.state.team;
    }

    private getAdjacentReachableSteps(player: PartyPlayer, reachablePathing: ReachablePathingState): GridCoord[] {
        return getReachableDestinations(reachablePathing)
            .filter((coord) => this.manhattanDistance(player.state.position, coord) === 1);
    }

    private countLegalExitOptions(sessionState: SessionEntry, playerId: PlayerId, coord: GridCoord): number {
        return CARDINAL_DIRECTIONS.reduce((count, direction) => {
            const nextCoord = {
                row: coord.row + direction.row,
                col: coord.col + direction.col,
            };
            if (!isPassableTile(sessionState.grid, nextCoord.row, nextCoord.col)) {
                return count;
            }

            const occupiedByOtherPlayer = sessionState.snapshot.players.some((candidate) =>
                candidate.attributes.id !== playerId
                && !candidate.state.abandoned
                && this.sameCoord(candidate.state.position, nextCoord),
            );
            return count + (occupiedByOtherPlayer ? 0 : 1);
        }, 0);
    }

    private countAdjacentBeneficialSanctuaries(sessionState: SessionEntry, player: PartyPlayer, coord: GridCoord): number {
        const objects = sessionState.snapshot.objects;
        if (!objects) {
            return 0;
        }

        const profile = getVirtualProfile(player);
        const healthAnchors = player.state.health < player.attributes.stats.maxHealth ? (objects.healthSanctuaries ?? []) : [];
        const attackAnchors = profile === 'aggressive' ? (objects.attackSanctuaries ?? []) : [];
        const anchors = [...healthAnchors, ...attackAnchors];

        return anchors.reduce((count, anchor) => count + (this.isAdjacentToSanctuaryFootprint(coord, anchor) ? 1 : 0), 0);
    }

    private isAdjacentToSanctuaryFootprint(coord: GridCoord, sanctuaryAnchor: GridCoord): boolean {
        const footprintTiles: GridCoord[] = [
            sanctuaryAnchor,
            { row: sanctuaryAnchor.row + 1, col: sanctuaryAnchor.col },
            { row: sanctuaryAnchor.row, col: sanctuaryAnchor.col + 1 },
            { row: sanctuaryAnchor.row + 1, col: sanctuaryAnchor.col + 1 },
        ];
        return footprintTiles.some((tile) => this.manhattanDistance(coord, tile) === 1);
    }

    private isPotentialChokePoint(sessionState: SessionEntry, coord: GridCoord): boolean {
        const passableExits = CARDINAL_DIRECTIONS.reduce((count, direction) => {
            const neighbor = {
                row: coord.row + direction.row,
                col: coord.col + direction.col,
            };
            return count + (isPassableTile(sessionState.grid, neighbor.row, neighbor.col) ? 1 : 0);
        }, 0);

        return passableExits > 0 && passableExits <= 2;
    }

    private computeCtfLaneAndEscortScore(
        sessionState: SessionEntry,
        player: PartyPlayer,
        coord: GridCoord,
    ): number {
        if (sessionState.snapshot.mode !== GameMode.Ctf) {
            return 0;
        }

        let score = 0;
        const snapshot = sessionState.snapshot;
        const laneAnchor = player.state.carriedFlag ? player.state.spawn : snapshot.flag;
        if (laneAnchor && (coord.row === laneAnchor.row || coord.col === laneAnchor.col)) {
            score += REACHABLE_TACTICAL_FLAG_LANE_WEIGHT;
        }

        const allyCarrier = snapshot.players.find((candidate) =>
            candidate.attributes.id !== player.attributes.id
            && !candidate.state.abandoned
            && !!candidate.state.carriedFlag
            && !!candidate.state.team
            && candidate.state.team === player.state.team,
        );
        if (allyCarrier) {
            const escortCorridorDistance = this.distanceToCorridor(coord, allyCarrier.state.position, allyCarrier.state.spawn);
            score += Math.max(0, 2 - escortCorridorDistance) * REACHABLE_TACTICAL_ESCORT_WEIGHT;
        }

        return score;
    }

    private distanceToCorridor(coord: GridCoord, endpointA: GridCoord, endpointB: GridCoord): number {
        const minRow = Math.min(endpointA.row, endpointB.row);
        const maxRow = Math.max(endpointA.row, endpointB.row);
        const minCol = Math.min(endpointA.col, endpointB.col);
        const maxCol = Math.max(endpointA.col, endpointB.col);

        const rowDistance = coord.row < minRow ? minRow - coord.row : coord.row > maxRow ? coord.row - maxRow : 0;
        const colDistance = coord.col < minCol ? minCol - coord.col : coord.col > maxCol ? coord.col - maxCol : 0;
        return rowDistance + colDistance;
    }

    private clamp(value: number, min: number, max: number): number {
        return Math.min(max, Math.max(min, value));
    }

    private manhattanDistance(from: GridCoord, to: GridCoord): number {
        return Math.abs(from.row - to.row) + Math.abs(from.col - to.col);
    }

    private recordBlockedMoveAttempt(sessionState: SessionEntry, playerId: PlayerId, blockedCoord: GridCoord): void {
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, playerId);
        const blockedTileKey = this.coordKey(blockedCoord);

        // Detection rule: repeated attempts toward the same blocked tile.
        stuckState.repeatedBlockedTileAttempts = stuckState.lastBlockedTileKey === blockedTileKey
            ? stuckState.repeatedBlockedTileAttempts + 1
            : 1;
        stuckState.lastBlockedTileKey = blockedTileKey;

        const blocker = sessionState.snapshot.players.find((candidate) =>
            candidate.attributes.id !== playerId
            && !candidate.state.abandoned
            && this.sameCoord(candidate.state.position, blockedCoord),
        );
        // Detection rule: blocked by the same unit over multiple decisions.
        if (blocker) {
            stuckState.repeatedBlockingUnitTurns = stuckState.lastBlockingUnitId === blocker.attributes.id
                ? stuckState.repeatedBlockingUnitTurns + 1
                : 1;
            stuckState.lastBlockingUnitId = blocker.attributes.id;
        } else {
            stuckState.repeatedBlockingUnitTurns = 0;
            stuckState.lastBlockingUnitId = null;
        }

        if (stuckState.repeatedBlockedTileAttempts >= STUCK_BLOCKED_TILE_THRESHOLD) {
            this.clearRouteCommitment(sessionState, playerId);
        }
    }

    private clearBlockedMoveSignals(sessionState: SessionEntry, playerId: PlayerId): void {
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, playerId);
        stuckState.lastBlockedTileKey = null;
        stuckState.repeatedBlockedTileAttempts = 0;
        stuckState.lastBlockingUnitId = null;
        stuckState.repeatedBlockingUnitTurns = 0;
    }

    private recordOutcomeForObjective(
        sessionState: SessionEntry,
        playerId: PlayerId,
        context: StuckOutcomeContext,
        outcomeSnapshot: PartySnapshot,
    ): void {
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, playerId);
        const updatedPlayer = outcomeSnapshot.players.find((player) => player.attributes.id === playerId);
        if (!updatedPlayer) {
            return;
        }

        if (outcomeSnapshot.combat || outcomeSnapshot.turn.phase === TurnPhase.Buff) {
            this.resetObjectiveTracking(sessionState, playerId);
            return;
        }

        const moved = !this.sameCoord(context.startPosition, updatedPlayer.state.position);
        const actedWithoutMoving = !moved && updatedPlayer.state.actionLeft < context.startActionLeft;
        if (actedWithoutMoving) {
            this.resetObjectiveTracking(sessionState, playerId);
            return;
        }

        const objectiveIsStable = !!context.objectiveKey && context.objectiveKey === stuckState.lastObjectiveKey;
        if (!context.objectiveKey) {
            stuckState.lastObjectiveKey = null;
            stuckState.turnsOnSameTileWithSameObjective = 0;
        } else {
            if (!objectiveIsStable) {
                stuckState.turnsOnSameTileWithSameObjective = 0;
            }

            // Detection rule: no displacement for 2+ decisions while chasing the same objective.
            stuckState.turnsOnSameTileWithSameObjective = moved
                ? 0
                : stuckState.turnsOnSameTileWithSameObjective + 1;
            stuckState.lastObjectiveKey = context.objectiveKey;
        }

        this.updateOscillationSignal(stuckState, updatedPlayer.state.position, moved, objectiveIsStable);

        if (context.objectiveKey === RECOVERY_OBJECTIVE_KEY) {
            if (moved) {
                stuckState.recoveryTurnsRemaining = 0;
                stuckState.turnsOnSameTileWithSameObjective = 0;
                stuckState.twoTileOscillationCount = 0;
                this.clearBlockedMoveSignals(sessionState, playerId);
            } else {
                stuckState.recoveryTurnsRemaining = Math.max(0, stuckState.recoveryTurnsRemaining - 1);
            }
            return;
        }

        if (this.shouldEnterRecovery(stuckState)) {
            stuckState.recoveryTurnsRemaining = RECOVERY_TURN_BUDGET;
        }

        this.updateSubgoalLifecycle(sessionState, playerId, context.objectiveKey, updatedPlayer.state.position, moved);
        this.updateRouteCommitmentLifecycle(sessionState, playerId, context.objectiveKey, moved);
    }

    private updateOscillationSignal(
        stuckState: VirtualPlayerStuckState,
        endPosition: GridCoord,
        moved: boolean,
        objectiveIsStable: boolean,
    ): void {
        const endKey = this.coordKey(endPosition);
        const completedBackAndForth = moved
            && objectiveIsStable
            && !!stuckState.previousPositionKey
            && !!stuckState.lastPositionKey
            && endKey === stuckState.previousPositionKey
            && endKey !== stuckState.lastPositionKey;

        // Detection rule: repeated A<->B back-and-forth with the same objective.
        if (completedBackAndForth) {
            stuckState.twoTileOscillationCount += 1;
        } else if (moved) {
            stuckState.twoTileOscillationCount = 0;
        }

        if (stuckState.lastPositionKey !== endKey) {
            stuckState.previousPositionKey = stuckState.lastPositionKey;
            stuckState.lastPositionKey = endKey;
        } else if (!stuckState.lastPositionKey) {
            stuckState.lastPositionKey = endKey;
        }

        if (moved || stuckState.recentPositionKeys.length === 0) {
            if (stuckState.recentPositionKeys[stuckState.recentPositionKeys.length - 1] !== endKey) {
                stuckState.recentPositionKeys.push(endKey);
                if (stuckState.recentPositionKeys.length > RECENT_POSITION_MEMORY) {
                    stuckState.recentPositionKeys.shift();
                }
            }
        }
    }

    private shouldEnterRecovery(stuckState: VirtualPlayerStuckState): boolean {
        if (stuckState.recoveryTurnsRemaining > 0) {
            return false;
        }

        return (
            stuckState.turnsOnSameTileWithSameObjective >= STUCK_SAME_TILE_TURNS_THRESHOLD
            || stuckState.twoTileOscillationCount >= STUCK_OSCILLATION_THRESHOLD
            || stuckState.repeatedBlockedTileAttempts >= STUCK_BLOCKED_TILE_THRESHOLD
            || stuckState.repeatedBlockingUnitTurns >= STUCK_BLOCKING_UNIT_THRESHOLD
        );
    }

    private resetObjectiveTracking(sessionState: SessionEntry, playerId: PlayerId): void {
        const stuckState = this.getOrCreateVirtualStuckState(sessionState, playerId);
        stuckState.lastObjectiveKey = null;
        stuckState.turnsOnSameTileWithSameObjective = 0;
        stuckState.twoTileOscillationCount = 0;
        stuckState.recoveryTurnsRemaining = 0;
        this.clearBlockedMoveSignals(sessionState, playerId);
        this.clearSubgoal(sessionState, playerId);
        this.clearRouteCommitment(sessionState, playerId);
    }

    private updateSubgoalLifecycle(
        sessionState: SessionEntry,
        playerId: PlayerId,
        objectiveKey: string | null,
        endPosition: GridCoord,
        moved: boolean,
    ): void {
        const subgoal = this.getSubgoalMap(sessionState).get(playerId);
        if (!subgoal) {
            return;
        }

        if (objectiveKey && subgoal.objectiveKey === objectiveKey) {
            if (subgoal.target && this.sameCoord(subgoal.target, endPosition)) {
                this.clearSubgoal(sessionState, playerId);
                return;
            }

            subgoal.turnsRemaining = Math.max(0, subgoal.turnsRemaining - 1);
            if (subgoal.turnsRemaining <= 0) {
                this.clearSubgoal(sessionState, playerId);
            }
            return;
        }

        if (moved) {
            subgoal.turnsRemaining = Math.max(0, subgoal.turnsRemaining - 1);
            if (subgoal.turnsRemaining <= 0) {
                this.clearSubgoal(sessionState, playerId);
            }
        }
    }

    private updateRouteCommitmentLifecycle(
        sessionState: SessionEntry,
        playerId: PlayerId,
        objectiveKey: string | null,
        moved: boolean,
    ): void {
        const commitment = this.getRouteCommitmentMap(sessionState).get(playerId);
        if (!commitment) {
            return;
        }

        if (objectiveKey && commitment.objectiveKey !== objectiveKey) {
            this.clearRouteCommitment(sessionState, playerId);
            return;
        }

        if (moved) {
            commitment.turnsRemaining = Math.max(0, commitment.turnsRemaining - 1);
            if (commitment.turnsRemaining <= 0) {
                this.clearRouteCommitment(sessionState, playerId);
            }
        }
    }

    private getOrCreateVirtualStuckState(sessionState: SessionEntry, playerId: PlayerId): VirtualPlayerStuckState {
        const map = sessionState.virtualStuckStateByPlayerId ?? new Map<PlayerId, VirtualPlayerStuckState>();
        if (!sessionState.virtualStuckStateByPlayerId) {
            sessionState.virtualStuckStateByPlayerId = map;
        }

        const existing = map.get(playerId);
        if (existing) {
            return existing;
        }

        const created: VirtualPlayerStuckState = {
            lastObjectiveKey: null,
            turnsOnSameTileWithSameObjective: 0,
            lastPositionKey: null,
            previousPositionKey: null,
            recentPositionKeys: [],
            twoTileOscillationCount: 0,
            lastBlockedTileKey: null,
            repeatedBlockedTileAttempts: 0,
            lastBlockingUnitId: null,
            repeatedBlockingUnitTurns: 0,
            recoveryTurnsRemaining: 0,
        };
        map.set(playerId, created);
        return created;
    }

    private buildMovementObjectiveKey(mode: GameMode, kind: string, destination: GridCoord): string {
        return `${mode}:${kind}:${this.coordKey(destination)}`;
    }

    private buildPlayerObjectiveKey(mode: GameMode, kind: string, targetPlayerId: PlayerId): string {
        return `${mode}:${kind}:${targetPlayerId}`;
    }

    private buildIdleObjectiveKey(mode: GameMode): string {
        return `${mode}:idle`;
    }

    private coordKey(coord: GridCoord): string {
        return `${coord.row}:${coord.col}`;
    }

    private sameCoord(left: GridCoord, right: GridCoord): boolean {
        return left.row === right.row && left.col === right.col;
    }

    private tryAttackAdjacentOpponent(snapshot: PartySnapshot, player: PartyPlayer): PartySnapshot | null {
        if (player.state.actionLeft <= 0) {
            return null;
        }

        const adjacentTarget = getAdjacentOpponents(snapshot, player)[0];
        if (!adjacentTarget) {
            return null;
        }

        return this.callbacks.executeAttack(snapshot.id, player.attributes.id, adjacentTarget.attributes.id) ?? null;
    }

    private rollVirtualDelaySeconds(): number {
        return Math.floor(Math.random() * (MAX_VIRTUAL_ACTION_DELAY_SECONDS - MIN_VIRTUAL_ACTION_DELAY_SECONDS + 1))
            + MIN_VIRTUAL_ACTION_DELAY_SECONDS;
    }

    private resetVirtualTurnState(sessionState: SessionEntry): void {
        sessionState.pendingVirtualTurnPlayerId = null;
        sessionState.pendingVirtualTurnDelaySeconds = null;
    }

    private didFallbackProgress(
        fallbackSnapshot: PartySnapshot,
        movedSnapshot: PartySnapshot,
        playerId: PlayerId,
        previousPosition: GridCoord,
    ): boolean {
        const fallbackPlayer = fallbackSnapshot.players.find((player) => player.attributes.id === playerId);
        const hasMoved = !!fallbackPlayer && (
            fallbackPlayer.state.position.row !== previousPosition.row
            || fallbackPlayer.state.position.col !== previousPosition.col
        );
        return !!fallbackSnapshot.combat || hasMoved || fallbackSnapshot !== movedSnapshot;
    }

}
