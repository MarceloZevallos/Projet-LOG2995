import { PartySnapshot, SessionState, TurnPhase } from '@common/party';
import { GameSessionServiceLifecycle } from './game-session.service.impl.lifecycle';
import { SessionEntry } from './game-session.types';
import { TURN_DURATION_SECONDS } from './game-session.utils';

export abstract class GameSessionServiceTurn extends GameSessionServiceLifecycle {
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

        if (snapshot.turn.order.length === 0) {
            snapshot.state = SessionState.Finished;
            snapshot.turn.phase = TurnPhase.Ended;
            return snapshot;
        }

        if (snapshot.turn.phase === TurnPhase.PreTurn) {
            return this.tickPreTurn(snapshot);
        }

        if (snapshot.turn.phase === TurnPhase.Turn) {
            return this.tickTurnPhase(sessionState, snapshot);
        }

        if (snapshot.turn.phase === TurnPhase.Combat && snapshot.combat) {
            return this.tickCombatPhase(sessionState, snapshot);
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

    private tickPreTurn(snapshot: PartySnapshot): PartySnapshot {
        snapshot.turn.preTurnRemainingSeconds = Math.max(0, snapshot.turn.preTurnRemainingSeconds - 1);
        if (snapshot.turn.preTurnRemainingSeconds === 0) {
            snapshot.turn.phase = TurnPhase.Turn;
            snapshot.turn.turnRemainingSeconds = TURN_DURATION_SECONDS;
        }
        return snapshot;
    }

    private tickTurnPhase(sessionState: SessionEntry, snapshot: PartySnapshot): PartySnapshot {
        const turnPlayerIdBeforeTick = snapshot.turn.order[snapshot.turn.currentIndex];
        const virtualTurnUpdate = this.virtualPlayerEngine.handleTurnTick(sessionState);
        const turnSnapshot = virtualTurnUpdate ?? snapshot;
        if (turnSnapshot.turn.phase !== TurnPhase.Turn) {
            return turnSnapshot;
        }

        const turnPlayerIdAfterTick = turnSnapshot.turn.order[turnSnapshot.turn.currentIndex];
        if (turnPlayerIdAfterTick !== turnPlayerIdBeforeTick) {
            return turnSnapshot;
        }

        turnSnapshot.turn.turnRemainingSeconds = Math.max(0, turnSnapshot.turn.turnRemainingSeconds - 1);
        if (turnSnapshot.turn.turnRemainingSeconds === 0) {
            return this.advanceToNextPlayer(turnSnapshot);
        }
        return turnSnapshot;
    }

    private tickCombatPhase(sessionState: SessionEntry, snapshot: PartySnapshot): PartySnapshot {
        if (this.isCombatRoundAnimationPending(sessionState)) {
            sessionState.combatAnimationFreezeSeconds = Math.max(0, sessionState.combatAnimationFreezeSeconds - 1);
            if (sessionState.combatAnimationFreezeSeconds === 0) {
                sessionState.pendingCombatRoundAnimationPlayers.clear();
            }
            return snapshot;
        }

        const virtualCombatUpdate = this.virtualPlayerEngine.handleCombatTick(sessionState);
        if (virtualCombatUpdate) {
            return virtualCombatUpdate;
        }

        snapshot.combat.remainingSeconds = Math.max(0, snapshot.combat.remainingSeconds - 1);
        if (snapshot.combat.remainingSeconds === 0) {
            return this.resolveCombatRound(sessionState) ?? snapshot;
        }
        return snapshot;
    }
}
