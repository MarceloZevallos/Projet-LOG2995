import { GridCoord } from '@common/game';
import { CombatPosture, InspectInfo, PartyId, PartySnapshot, PlayerId, SessionState, TurnPhase } from '@common/party';
import { Injectable, Logger } from '@nestjs/common';
import { areCardinallyAdjacent } from './combat-engine.service';
import { GameSessionServiceTurn } from './game-session.service.impl.turn';
import { SessionEntry } from './game-session.types';
import {
    COMBAT_TURN_DURATION_SECONDS,
    getTileTypeAt,
    isPassableTile,
    isValidMove,
    TILE_BASE_ID,
    TILE_INFO_BY_ID,
} from './game-session.utils';

const NO_OP_LOGGER = { log: () => undefined } as unknown as Logger;

@Injectable()
export class GameSessionService extends GameSessionServiceTurn {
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
        if (!attacker || !target || attacker.state.abandoned || target.state.abandoned) {
            return undefined;
        }

        const interaction = interactionByPlayer.get(attackerId);
        if (!interaction || attacker.state.actionLeft <= 0) {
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
            posture: { p1: CombatPosture.None, p2: CombatPosture.None },
            choices: { p1Submitted: false, p2Submitted: false },
        };

        sessionState.combatAnimationFreezeSeconds = 0;
        sessionState.pendingCombatRoundAnimationPlayers.clear();
        sessionState.pendingVirtualCombatDelayByPlayer.clear();
        this.resetVirtualTurnState(sessionState);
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
        sessionState.pendingVirtualCombatDelayByPlayer.delete(playerId);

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
        return !!interaction && (interaction.canMove || interaction.canAct);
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

    movePlayer(
        partyId: PartyId,
        playerId: PlayerId,
        newPosition: GridCoord,
        isTeleporting = false,
        logger: Logger = NO_OP_LOGGER,
    ): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;

        const { snapshot, grid } = sessionState;
        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player || player.state.abandoned || !this.isCurrentPlayerTurn(snapshot, playerId)) {
            return undefined;
        }

        const currentPosition = player.state.position;
        if (currentPosition.row === newPosition.row && currentPosition.col === newPosition.col) {
            return undefined;
        }
        if (!this.canMoveToTarget(snapshot, grid, playerId, newPosition)) {
            return undefined;
        }

        if (snapshot.debugMode && isTeleporting) {
            return this.finalizeMove(sessionState, snapshot, player, playerId, newPosition);
        }
        if (!isValidMove(player, newPosition, grid)) {
            return undefined;
        }

        logger.log('isValidMove');
        this.applyMovementCost(player, grid, newPosition);
        return this.finalizeMove(sessionState, snapshot, player, playerId, newPosition);
    }

    private canMoveToTarget(snapshot: PartySnapshot, grid: number[][], playerId: PlayerId, target: GridCoord): boolean {
        const occupiedByOtherPlayer = snapshot.players.some(
            (currentPlayer) =>
                currentPlayer.attributes.id !== playerId
                && !currentPlayer.state.abandoned
                && currentPlayer.state.position.row === target.row
                && currentPlayer.state.position.col === target.col,
        );
        return !occupiedByOtherPlayer && isPassableTile(grid, target.row, target.col);
    }

    private applyMovementCost(player: PartySnapshot['players'][number], grid: number[][], target: GridCoord): void {
        const tileType = getTileTypeAt(grid, target.row, target.col);
        const tileInfo = TILE_INFO_BY_ID.get(tileType) ?? TILE_INFO_BY_ID.get(TILE_BASE_ID);
        if (tileInfo) {
            player.state.movementLeft -= tileInfo.movementCost;
        }
    }

    private finalizeMove(
        sessionState: SessionEntry,
        snapshot: PartySnapshot,
        player: PartySnapshot['players'][number],
        playerId: PlayerId,
        target: GridCoord,
    ): PartySnapshot {
        sessionState.lastVirtualMoveByPlayerId.set(playerId, { ...player.state.position });
        player.state.position = target;
        this.markTileVisited(sessionState, playerId, player.state.position);
        return this.shouldAutoEndTurn(player) ? this.advanceToNextPlayer(snapshot) : snapshot;
    }
}
