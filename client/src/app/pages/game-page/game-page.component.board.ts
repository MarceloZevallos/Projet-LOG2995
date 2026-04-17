import { Directive, inject } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { DOOR_CLOSED, WALL } from '@app/constants/board-mapping.constants';
import { canPlayersFight, cellToGridCoord, findPlayerAtCell } from '@app/pages/game-page/game-page.helpers';
import { Direction } from '@app/services/game/movement.types';
import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { ExecuteBuffPayload, MovePlayerPayload } from '@app/services/socket/game-socket.types';
import { GridCoord } from '@common/game';
import { GameMode, PartyPlayer, PartySnapshot, PlayerId } from '@common/party';
import { PlayerBuff } from '@common/player';
import { isCombatFeedbackParticipant } from './game-page-combat-feedback.utils';
import { resolveAvailableActionTargets } from './game-page.component.action-targets.utils';
import { GRID_WALKING_ANIMATION_DURATION_MS } from './game-page.component.base.constants';
import { GamePageComponentSupportBase } from './game-page.component.support';

@Directive()
export abstract class GamePageComponentBoardBase extends GamePageComponentSupportBase {
    private readonly boardSanctuaryService = inject(SanctuaryService);
    private lastPublishedInteractionAvailabilitySignature: string | null = null;

    protected updateReachableTiles(player: PartyPlayer): void {
        if (!this.isPlayerTurn()) {
            this.lastPublishedInteractionAvailabilitySignature = null;
            this.hideAllReachableTiles();
            this.syncActionHighlights();
            return;
        }

        this.movementService.calculateReachableTiles(player, this.board().grid);
        this.publishInteractionAvailability(player);
        this.syncActionHighlights();
        this.board.update((board) => board);
    }

    protected syncActionHighlights(): void {
        const player = this.player();
        if (!this.actionPrimed() || !this.isPlayerTurn() || !player || player.state.actionLeft <= 0) {
            this.actionHighlightCoords.set([]);

            return;
        }

        const grid = this.board().grid;

        this.actionHighlightCoords.set(resolveAvailableActionTargets({
            player,
            grid,
            adjacentDistance: this.adjacentDistance,
            getPlayerAtCell: (cell) => this.getPlayerAtCell(cell),
            getSanctuaryPos: (cell) => this.boardSanctuaryService.getSanctuaryPos(cell, grid) ?? null,
            isSanctuaryUsable: (sanctuaryPos) =>
                this.boardSanctuaryService.isSanctuaryActive(sanctuaryPos, this.inactiveSanctuaries())
                && this.canUseSanctuary(sanctuaryPos),
        }));
    }

    protected movePlayer(cell: Cell, isTeleporting = false): void {
        if (this.snapshot()?.flagTransferRequest) {
            return;
        }

        const board = this.board();
        const player = this.player();
        if (!player) return;

        const initialCell = this.getCellByGridCoord(player.state.position);
        initialCell?.updateObject(initialCell.object);

        if ((!cell.isReachable && !isTeleporting) || cell === initialCell) {
            initialCell?.placeAvatar(player.attributes.avatar);
            this.board.set(board);
            return;
        }

        const position = cellToGridCoord(cell);
        player.state.position = position;
        if (!isTeleporting) {
            player.state.movementLeft = Math.max(0, player.state.movementLeft - cell.getMovementCost());
        }

        const partyId = this.partyId();
        if (!partyId) return;

        const payload: MovePlayerPayload = { partyId, player: player.attributes.id, newPosition: position, isTeleporting };
        this.gameSocketService.movePlayer(payload);

        initialCell?.updateObject(initialCell.object);
        cell.placeAvatar(player.attributes.avatar);
        this.startWalkingAnimationForPlayer(player.attributes.id, position, player.attributes.avatar);
        this.player.set(player);
        this.updateReachableTiles(player);
    }

    protected publishInteractionAvailability(player: PartyPlayer): void {
        const snapshot = this.snapshot();
        const partyId = this.partyId();
        const playerId = this.playerId();
        const pendingFlagTransfer = snapshot?.flagTransferRequest;
        if (pendingFlagTransfer && player.attributes.id === playerId) {
            this.lastPublishedInteractionAvailabilitySignature = null;
            return;
        }
        if (!snapshot || !partyId || !playerId || player.attributes.id !== playerId || !this.isPlayerTurn()) {
            this.lastPublishedInteractionAvailabilitySignature = null;
            return;
        }

        const canMove = this.canCurrentPlayerMove(player);
        const canAct = this.canCurrentPlayerAct(player);
        const moveAndActValues = `${canMove ? 1 : 0}|${canAct ? 1 : 0}`;
        const availabilitySignature = `${partyId}|${playerId}|${snapshot.turn.phase}|${snapshot.turn.currentIndex}|${moveAndActValues}`;
        if (availabilitySignature === this.lastPublishedInteractionAvailabilitySignature) {
            return;
        }

        this.lastPublishedInteractionAvailabilitySignature = availabilitySignature;
        this.gameSocketService.setInteractionAvailability({
            partyId,
            playerId,
            canMove,
            canAct,
        });
    }

    protected canCurrentPlayerMove(player: PartyPlayer): boolean {
        const pendingFlagTransfer = this.snapshot()?.flagTransferRequest;
        if (pendingFlagTransfer && this.playerId() === player.attributes.id) {
            return false;
        }

        if (player.state.movementLeft <= 0) {
            return false;
        }

        return this.board().grid.cells.some((column) =>
            column.some((cell) => cell.isReachable
                && (cell.position.x !== player.state.position.row || cell.position.y !== player.state.position.col)),
        );
    }

    protected canCurrentPlayerAct(player: PartyPlayer): boolean {
        if (player.state.actionLeft <= 0) {
            return false;
        }

        const snapshot = this.snapshot();
        if (!snapshot) {
            return false;
        }

        if (snapshot.players.some((candidate) => canPlayersFight(player, candidate, this.adjacentDistance))) {
            return true;
        }

        if (this.hasAdjacentDoor(player)) {
            return true;
        }

        if (this.hasUsableAdjacentSanctuary(player)) {
            return true;
        }

        return this.hasAdjacentFlagTransferOpportunity(player, snapshot);
    }

    protected applyWalkingAnimations(previousSnapshot: PartySnapshot | null, snapshot: PartySnapshot): void {
        if (!previousSnapshot) return;

        const previousPlayersById = new Map(previousSnapshot.players.map((player) => [player.attributes.id, player] as const));
        for (const player of snapshot.players) {
            if (player.state.abandoned) continue;

            const previousPlayer = previousPlayersById.get(player.attributes.id);
            if (!previousPlayer || previousPlayer.state.abandoned) continue;

            const previousPosition = previousPlayer.state.position;
            const currentPosition = player.state.position;
            const hasMoved = previousPosition.row !== currentPosition.row || previousPosition.col !== currentPosition.col;
            if (!hasMoved) continue;

            this.startWalkingAnimationForPlayer(player.attributes.id, currentPosition, player.attributes.avatar);
        }
    }

    protected startWalkingAnimationForPlayer(playerId: PlayerId, fallbackPosition: GridCoord, avatarPath?: string | null): void {
        this.clearWalkingAnimationTimeout(playerId);

        const startTimeoutId = setTimeout(() => {
            this.walkingAnimationTimeouts.delete(playerId);

            const currentCell = this.getPlayerCell(playerId) ?? this.getCellByGridCoord(fallbackPosition);
            const currentAvatarPath = avatarPath ?? currentCell?.avatarPath;
            if (!currentCell || !currentCell.isAvatar || !currentAvatarPath) {
                return;
            }

            currentCell.placeAvatar(currentAvatarPath, 'walking');
            this.board.update((board) => board);

            const idleTimeoutId = setTimeout(() => {
                this.walkingAnimationTimeouts.delete(playerId);

                const idleCell = this.getPlayerCell(playerId) ?? this.getCellByGridCoord(fallbackPosition);
                if (!idleCell || !idleCell.isAvatar || !idleCell.avatarPath) {
                    return;
                }

                idleCell.placeAvatar(idleCell.avatarPath, 'idle');
                this.board.update((board) => board);
            }, GRID_WALKING_ANIMATION_DURATION_MS);

            this.walkingAnimationTimeouts.set(playerId, idleTimeoutId);
        });

        this.walkingAnimationTimeouts.set(playerId, startTimeoutId);
    }

    protected getPlayerCell(playerId: PlayerId): Cell | null {
        const position = this.getKnownPlayerPosition(playerId);
        return position ? this.getCellByGridCoord(position) : null;
    }

    protected getKnownPlayerPosition(playerId: PlayerId): GridCoord | null {
        const snapshotPlayer = this.snapshot()?.players.find((player) => player.attributes.id === playerId);
        if (snapshotPlayer) {
            return snapshotPlayer.state.position;
        }

        const localPlayer = this.player();
        if (localPlayer?.attributes.id === playerId) {
            return localPlayer.state.position;
        }

        return null;
    }

    protected getCellByGridCoord(position: GridCoord): Cell | null {
        return this.board().grid.cells[position.col]?.[position.row] ?? null;
    }

    protected isFreeDebugDestination(cell: Cell): boolean {
        const hasPlayer = !!this.getPlayerAtCell(cell);
        const hasBlockingObject = cell.texture === DOOR_CLOSED || cell.texture === WALL;
        const hasSanctuary = this.boardSanctuaryService.isUnderSanctuary(cell, this.board().grid);
        return !hasPlayer && !hasBlockingObject && !hasSanctuary;
    }

    protected getCellInDirection(direction: Direction): Cell | null {
        const player = this.player();
        if (!player) return null;

        const directionVector = this.movementService.getDirectionVector(direction);
        const newPosition: GridCoord = {
            row: player.state.position.row + directionVector.row,
            col: player.state.position.col + directionVector.col,
        };
        return this.board().grid.cells[newPosition.col]?.[newPosition.row] ?? null;
    }

    protected getPlayerAtCell(cell: Cell): PartyPlayer | undefined {
        return findPlayerAtCell(this.snapshot(), cell);
    }

    protected buffPlayer(sanctuaryPos: GridCoord): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        if (!partyId || !playerId || !sanctuaryPos) return;

        const payload: ExecuteBuffPayload = {
            partyId,
            playerId,
            sanctuaryPos,
        };
        this.gameSocketService.executeBuff(payload);
    }

    protected canUseSanctuary(sanctuaryPos: GridCoord): boolean {
        const player = this.player();
        if (!player) return false;
        const sanctuary = this.sanctuaries().find(
            (candidate) => candidate.pos.col === sanctuaryPos.col && candidate.pos.row === sanctuaryPos.row,
        );
        if (!sanctuary) return false;
        const playerBuff = player.state.buff[sanctuary.type as keyof PlayerBuff];
        if (!playerBuff) return true;
        return playerBuff.timeSinceBuffed === undefined && playerBuff.sanctuaryPos === undefined;
    }

    protected findPlayerById(playerId: PlayerId): PartyPlayer | undefined {
        return this.snapshot()?.players.find((player) => player.attributes.id === playerId);
    }

    protected areCardinallyAdjacent(left: GridCoord, right: GridCoord): boolean {
        const rowDiff = Math.abs(left.row - right.row);
        const colDiff = Math.abs(left.col - right.col);
        return (rowDiff === 1 && colDiff === 0) || (rowDiff === 0 && colDiff === 1);
    }

    private hasAdjacentDoor(player: PartyPlayer): boolean {
        const { row, col } = player.state.position;
        const candidates: GridCoord[] = [
            { row: row + 1, col },
            { row: row - 1, col },
            { row, col: col + 1 },
            { row, col: col - 1 },
        ];

        return candidates.some((coord) => this.board().grid.cells[coord.col]?.[coord.row]?.texture.includes('door'));
    }

    private hasUsableAdjacentSanctuary(player: PartyPlayer): boolean {
        const playerPosition = player.state.position;
        return this.sanctuaries().some((sanctuary) => {
            if (!this.isSanctuaryActive(sanctuary.pos)) return false;
            if (!this.canUseSanctuary(sanctuary.pos)) return false;

            const footprint: GridCoord[] = [
                sanctuary.pos,
                { row: sanctuary.pos.row + 1, col: sanctuary.pos.col },
                { row: sanctuary.pos.row, col: sanctuary.pos.col + 1 },
                { row: sanctuary.pos.row + 1, col: sanctuary.pos.col + 1 },
            ];

            return footprint.some((tile) => this.areCardinallyAdjacent(playerPosition, tile));
        });
    }

    private isSanctuaryActive(sanctuaryPos: GridCoord): boolean {
        return !this.inactiveSanctuaries().some(
            (inactive) => inactive.row === sanctuaryPos.row && inactive.col === sanctuaryPos.col,
        );
    }

    private hasAdjacentFlagTransferOpportunity(player: PartyPlayer, snapshot: PartySnapshot): boolean {
        if (snapshot.mode !== GameMode.Ctf || !!snapshot.flagTransferRequest || !player.state.team) {
            return false;
        }

        const playerHasFlag = !!player.state.carriedFlag;
        return snapshot.players.some((candidate) => {
            if (candidate.attributes.id === player.attributes.id || candidate.state.abandoned) return false;
            if (candidate.state.team !== player.state.team) return false;

            const candidateHasFlag = !!candidate.state.carriedFlag;
            if (candidateHasFlag === playerHasFlag) return false;

            return this.areCardinallyAdjacent(player.state.position, candidate.state.position);
        });
    }

    protected updateResolvingCombat(previousSnapshot: PartySnapshot | null, snapshot: PartySnapshot): void {
        if (snapshot.combat) {
            this.clearResolvingCombat();
            return;
        }

        const playerId = this.playerId();
        const previousCombat = previousSnapshot?.combat;
        const feedback = snapshot.combatFeedback;
        if (!playerId || !previousCombat || !feedback) {
            return;
        }
        if (!isCombatFeedbackParticipant(feedback, playerId)) {
            return;
        }
        if (previousCombat.p1Id !== playerId && previousCombat.p2Id !== playerId) {
            return;
        }

        this.resolvingCombat.set({
            ...previousCombat,
            choices: { ...previousCombat.choices },
            posture: { ...previousCombat.posture },
            result: feedback.result,
        });

        const opponentId = previousCombat.p1Id === playerId ? previousCombat.p2Id : previousCombat.p1Id;
        this.resolvingCombatOpponent.set(snapshot.players.find((player) => player.attributes.id === opponentId));

        if (!previousCombat.lastRound) {
            this.resolvingCombatPlayerRound.set(undefined);
            this.resolvingCombatOpponentRound.set(undefined);
            return;
        }

        const playerRound = previousCombat.lastRound.p1.playerId === playerId ? previousCombat.lastRound.p1 : previousCombat.lastRound.p2;
        const opponentRound = previousCombat.lastRound.p1.playerId === playerId ? previousCombat.lastRound.p2 : previousCombat.lastRound.p1;
        this.resolvingCombatPlayerRound.set(playerRound);
        this.resolvingCombatOpponentRound.set(opponentRound);
    }

}
