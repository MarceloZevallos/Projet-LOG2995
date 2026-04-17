import { GridCoord } from '@common/game';
import { CreateSessionPayload } from '@common/game-session';
import { GameMode, PartyId, PartyPlayer, PartySnapshot, SessionState, TurnPhase } from '@common/party';
import { applyCombatVictory, createAbandonCombatResult } from './combat-engine.service';
import { PlayerInput } from './game-session.types';
import {
    calculateVisitedTilesPercentage,
    countDoorTiles,
    countVisitableTiles,
    createPlayerAtSpawn,
    PRE_TURN_DURATION_SECONDS,
    REQUIRED_VICTORIES_TO_WIN,
    shuffleInPlace,
    takeRandomSpawn,
    TURN_DURATION_SECONDS,
    updateVisibleSpawns,
} from './game-session.utils';
import { GameSessionServiceCore } from './game-session.service.impl.core';

export interface EndGameSessionMetrics {
    doorsApplicable: boolean;
    doorsManipulatedPercentage: number;
    flagHoldersApplicable: boolean;
    flagHoldersCount: number;
    sanctuariesApplicable: boolean;
    sanctuariesUsedPercentage: number;
    tilesVisitedPercentage: number;
}

export abstract class GameSessionServiceLifecycle extends GameSessionServiceCore {
    createSession(payload: CreateSessionPayload): PartySnapshot {
        const {
            partyId,
            spawnPoints,
            host,
            gameId,
            grid,
            sanctuaries,
            virtualPlayers = [],
        } = payload;

        if (this.sessions.has(partyId)) {
            throw new Error(`Session ${partyId} already exists`);
        }

        const remainingSpawns = spawnPoints.map((spawn) => ({ ...spawn }));
        const hostSpawn = takeRandomSpawn(remainingSpawns);
        if (!hostSpawn) {
            throw new Error('No spawn points available for this session');
        }

        const hostPlayer = createPlayerAtSpawn(host, hostSpawn);
        const initialPlayers = [hostPlayer];
        const interactionByPlayer = new Map<string, { canMove: boolean; canAct: boolean }>();
        interactionByPlayer.set(hostPlayer.attributes.id, { canMove: true, canAct: true });

        for (const player of virtualPlayers) {
            if (initialPlayers.some((existingPlayer) => existingPlayer.attributes.id === player.attributes.id)) {
                continue;
            }

            const assignedSpawn = takeRandomSpawn(remainingSpawns);
            if (!assignedSpawn) {
                throw new Error('No spawn points available for all players in this session');
            }

            const sessionPlayer = createPlayerAtSpawn(player, assignedSpawn);
            initialPlayers.push(sessionPlayer);
            interactionByPlayer.set(sessionPlayer.attributes.id, { canMove: true, canAct: true });
        }

        const snapshot: PartySnapshot = {
            id: partyId,
            gameId,
            mode: GameMode.Classic,
            state: SessionState.Waiting,
            players: initialPlayers,
            turn: {
                order: initialPlayers.map((player) => player.attributes.id),
                currentIndex: 0,
                phase: TurnPhase.PreTurn,
                preTurnRemainingSeconds: PRE_TURN_DURATION_SECONDS,
                turnRemainingSeconds: TURN_DURATION_SECONDS,
            },
            visibleSpawns: [],
            sanctuaries,
            debugMode: false,
            flag: undefined,
            objects: {
                spawn: spawnPoints.map((spawn) => ({ ...spawn })),
                attackSanctuaries: [],
                healthSanctuaries: [],
            },
        };
        updateVisibleSpawns(snapshot);

        const visitedTilesByPlayer = new Map<string, Set<string>>();
        const sessionEntry = {
            snapshot,
            remainingSpawns,
            grid,
            interactionByPlayer,
            visitedTilesByPlayer,
            totalVisitableTiles: countVisitableTiles(grid),
            totalDoorTiles: countDoorTiles(grid),
            manipulatedDoorTiles: new Set<string>(),
            totalSanctuaries: sanctuaries.length,
            usedSanctuaries: new Set<string>(),
            flagHolderPlayerIds: new Set<string>(),
            combatFeedbackCounter: 0,
            combatAnimationFreezeSeconds: 0,
            pendingCombatRoundAnimationPlayers: new Set<string>(),
            pendingVirtualTurnPlayerId: null,
            pendingVirtualTurnDelaySeconds: null,
            pendingVirtualCombatDelayByPlayer: new Map<string, number>(),
            lastVirtualMoveByPlayerId: new Map<string, GridCoord>(),
            virtualStuckStateByPlayerId: new Map(),
            pendingTileUpdates: [],
        };

        for (const player of initialPlayers) {
            this.markTileVisited(sessionEntry, player.attributes.id, player.state.position);
        }

        this.sessions.set(partyId, sessionEntry);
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

    getEndGameSessionMetrics(partyId: PartyId): EndGameSessionMetrics {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) {
            return {
                doorsApplicable: false,
                doorsManipulatedPercentage: 0,
                flagHoldersApplicable: false,
                flagHoldersCount: 0,
                sanctuariesApplicable: false,
                sanctuariesUsedPercentage: 0,
                tilesVisitedPercentage: 0,
            };
        }

        const visitedTiles = new Set<string>();
        for (const visitedByPlayer of sessionState.visitedTilesByPlayer.values()) {
            for (const coord of visitedByPlayer) {
                visitedTiles.add(coord);
            }
        }

        return {
            doorsApplicable: sessionState.totalDoorTiles > 0,
            doorsManipulatedPercentage: this.calculatePercentage(sessionState.manipulatedDoorTiles.size, sessionState.totalDoorTiles),
            flagHoldersApplicable: sessionState.snapshot.mode === GameMode.Ctf,
            flagHoldersCount: sessionState.flagHolderPlayerIds.size,
            sanctuariesApplicable: sessionState.totalSanctuaries > 0,
            sanctuariesUsedPercentage: this.calculatePercentage(sessionState.usedSanctuaries.size, sessionState.totalSanctuaries),
            tilesVisitedPercentage: calculateVisitedTilesPercentage(visitedTiles.size, sessionState.totalVisitableTiles),
        };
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
        this.markTileVisited(sessionState, sessionPlayer.attributes.id, sessionPlayer.state.position);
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
        if (this.isVirtualPlayer(leavingPlayer)) return snapshot;
        const organizerLeft = !!leavingPlayer.attributes.isOrganizer;

        remainingSpawns.push({ ...leavingPlayer.state.spawn });
        sessionState.interactionByPlayer.delete(playerId);
        sessionState.pendingVirtualCombatDelayByPlayer.delete(playerId);
        sessionState.virtualStuckStateByPlayerId?.delete(playerId);
        if (sessionState.pendingVirtualTurnPlayerId === playerId) {
            this.resetVirtualTurnState(sessionState);
        }

        leavingPlayer.state.abandoned = true;
        leavingPlayer.state.active = false;
        leavingPlayer.state.movementLeft = 0;
        leavingPlayer.state.actionLeft = 0;
        if (organizerLeft) {
            snapshot.debugMode = false;
        }

        updateVisibleSpawns(snapshot);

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
        if (snapshot.players.length < 2) return undefined;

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
        snapshot.players.forEach((player) => {
            player.state.active = false;
            player.state.movementLeft = player.attributes.stats.speed;
            player.state.actionLeft = 1;
            player.state.abandoned = false;
        });
        this.resetVirtualTurnState(sessionState);
        sessionState.pendingVirtualCombatDelayByPlayer.clear();

        const firstId = snapshot.turn.order[0];
        const firstPlayer = snapshot.players.find((player) => player.attributes.id === firstId);
        if (firstPlayer) {
            firstPlayer.state.active = true;
        }

        updateVisibleSpawns(snapshot);
        return snapshot;
    }

    completeCombatRoundAnimation(partyId: string, playerId: string, round: number): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot } = sessionState;
        const combat = snapshot.combat;

        if (!combat || combat.result || combat.lastRound?.round !== round) {
            return snapshot;
        }

        if (combat.p1Id !== playerId && combat.p2Id !== playerId) {
            return undefined;
        }

        sessionState.pendingCombatRoundAnimationPlayers.delete(playerId);
        if (sessionState.pendingCombatRoundAnimationPlayers.size === 0) {
            sessionState.combatAnimationFreezeSeconds = 0;
        }

        return snapshot;
    }
}
