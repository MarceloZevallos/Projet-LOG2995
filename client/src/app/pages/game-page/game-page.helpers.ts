import { WritableSignal } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { SelectorObject } from '@app/classes/selector-object';
import { DOOR_CLOSED, DOOR_OPENED, ICE, SPAWN, WALL, WATER } from '@app/constants/board-mapping.constants';
import { TileId } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { BoardConfigService } from '@app/services/board/board-config.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { SelectorService } from '@app/services/editor/selector.service';
import { GameSocketService } from '@app/services/socket/game-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { GridCoord } from '@common/game';
import { PartyPlayer, PartySnapshot, SessionState, TurnPhase } from '@common/party';

export const SNAPSHOT_WAIT_ATTEMPTS = 20;
export const SNAPSHOT_WAIT_DELAY_MS = 250;
export const MAX_MESSAGE_HISTORY = 24;

interface BoardLoadDependencies {
    editBoardService: EditBoardService;
    selectorService: SelectorService;
    notificationService: NotificationService;
    boardConfigService: BoardConfigService;
}

interface BoardLoadTargets {
    boardSignal: WritableSignal<Board>;
    spawnPointsSignal: WritableSignal<GridCoord[]>;
}

export function serializeBoardGrid(board: Board): number[][] {
    return board.grid.cells.map((column) => column.map((cell) => getTileId(cell.texture)));
}

export async function loadGameBoard(
    gameId: string,
    dependencies: BoardLoadDependencies,
    targets: BoardLoadTargets,
): Promise<boolean> {
    const { editBoardService, selectorService, notificationService, boardConfigService } = dependencies;
    const { boardSignal, spawnPointsSignal } = targets;
    editBoardService.boardId = gameId;
    const board = await editBoardService.getBoard();
    if (!board) {
        notificationService.showError('Impossible de charger la carte de la partie.');
        return false;
    }

    boardSignal.set(board);
    const objects = editBoardService.getObjects();
    const mode = board.mode;
    boardConfigService.setConfig(board.mode, board.size);
    selectorService.initItemsEdit(boardSignal(), objects, mode);
    spawnPointsSignal.set(editBoardService.objects?.spawn ?? []);
    return true;
}

export async function waitForSnapshot(
    gameSocketService: GameSocketService,
    partyId: string,
): Promise<PartySnapshot | null> {
    for (let attempt = 0; attempt < SNAPSHOT_WAIT_ATTEMPTS; attempt++) {
        const snapshot = await gameSocketService.getSnapshot(partyId);
        if (snapshot) return snapshot;
        await waitForDuration(SNAPSHOT_WAIT_DELAY_MS);
    }
    return null;
}

export function renderSnapshotOnBoard(board: Board, snapshot: PartySnapshot, spawnPoints: GridCoord[]): void {
    const occupiedKeys = new Set(
        snapshot.players
            .filter((player) => !player.state.abandoned)
            .map((player) => positionToKey(player.state.position)),
    );
    const visibleSpawnKeys = new Set(snapshot.visibleSpawns.map(positionToKey));

    resetBoardRenderState(board);
    renderVisibleSpawns(board, spawnPoints, occupiedKeys, visibleSpawnKeys);
    renderPlayers(board, snapshot);
    renderFlag(board, snapshot.flag);
}

export function findPlayerAtCell(snapshot: PartySnapshot | null, cell: Cell): PartyPlayer | undefined {
    const targetPosition = cellToGridCoord(cell);
    return snapshot?.players.find(
        (player) => !player.state.abandoned
            && player.state.position.row === targetPosition.row
            && player.state.position.col === targetPosition.col,
    );
}

export function canPlayersFight(player: PartyPlayer, target: PartyPlayer, adjacentDistance: number): boolean {
    if (player.attributes.id === target.attributes.id || target.state.abandoned) return false;
    if (player.state.team && target.state.team && player.state.team === target.state.team) return false;

    const playerPosition = player.state.position;
    const targetPosition = target.state.position;
    const rowDistance = Math.abs(playerPosition.row - targetPosition.row);
    const colDistance = Math.abs(playerPosition.col - targetPosition.col);

    const isHorizontalFight = rowDistance === 0 && colDistance === adjacentDistance;
    const isVerticalFight = colDistance === 0 && rowDistance === adjacentDistance;

    return isHorizontalFight || isVerticalFight;
}

export function collectJournalMessages(
    previousSnapshot: PartySnapshot | null,
    currentSnapshot: PartySnapshot,
    currentPlayerId: string | null,
): string[] {
    const messages: string[] = [];
    appendLifecycleMessages(messages, previousSnapshot, currentSnapshot);
    appendCombatMessages(messages, previousSnapshot, currentSnapshot);
    appendRosterMessages(messages, previousSnapshot, currentSnapshot, currentPlayerId);
    appendFlagMessages(messages, previousSnapshot, currentSnapshot);
    appendBuffMessages(messages, previousSnapshot, currentSnapshot);
    appendTurnMessages(messages, previousSnapshot, currentSnapshot);
    return messages;
}

export function cellToGridCoord(cell: Cell): GridCoord {
    return {
        row: cell.position.x,
        col: cell.position.y,
    };
}

export async function waitForDuration(durationMs: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, durationMs));
}

function getTileId(texture: string): number {
    switch (texture) {
        case WATER:
            return TileId.Water;
        case ICE:
            return TileId.Ice;
        case WALL:
            return TileId.Wall;
        case DOOR_CLOSED:
            return TileId.DoorClosed;
        case DOOR_OPENED:
            return TileId.DoorOpened;
        default:
            return TileId.Base;
    }
}

function positionToKey(position: GridCoord): string {
    return `${position.row}:${position.col}`;
}

function resetBoardRenderState(board: Board): void {
    for (const column of board.grid.cells) {
        for (const cell of column) {
            cell.isUnusedSpawnPoint = false;
            if (cell.isAvatar) {
                cell.updateObject(cell.object);
                continue;
            }
            if (cell.object?.texture === 'flag') {
                cell.resetObject();
            }
        }
    }
}

function renderVisibleSpawns(
    board: Board,
    spawnPoints: GridCoord[],
    occupiedKeys: Set<string>,
    visibleSpawnKeys: Set<string>,
): void {
    for (const spawnPoint of spawnPoints) {
        const cell = board.grid.cells[spawnPoint.col]?.[spawnPoint.row];
        if (!cell) continue;

        const spawnKey = positionToKey(spawnPoint);
        const isVisibleSpawn = visibleSpawnKeys.has(spawnKey);

        cell.objectPath = `assets/objects/${SPAWN}.png`;
        cell.isUnusedSpawnPoint = isVisibleSpawn && !occupiedKeys.has(spawnKey);
    }
}

function renderPlayers(board: Board, snapshot: PartySnapshot): void {
    for (const player of snapshot.players) {
        if (player.state.abandoned) continue;
        const position = player.state.position;
        const cell = board.grid.cells[position.col]?.[position.row];
        cell?.placeAvatar(player.attributes.avatar);
    }
}

function renderFlag(board: Board, flag: GridCoord | undefined): void {
    if (!flag) return;

    const flagCell = board.grid.cells[flag.col]?.[flag.row];
    if (!flagCell || flagCell.isAvatar) return;

    const flagObject = {
        texture: 'flag',
        textureDisplay: 'Drapeau',
        path: 'assets/objects/flag.png',
        description: 'Ramenez-le a votre point de depart pour gagner',
    } as SelectorObject;
    flagCell.object = flagObject;
    flagCell.objectPath = 'assets/objects/flag.png';
}

function appendLifecycleMessages(
    messages: string[],
    previousSnapshot: PartySnapshot | null,
    currentSnapshot: PartySnapshot,
): void {
    if (!previousSnapshot && currentSnapshot.players.length > 0) {
        messages.push('Partie chargee.');
        return;
    }

    if (previousSnapshot?.state !== currentSnapshot.state && currentSnapshot.state === SessionState.Started) {
        messages.push('La partie commence.');
    }
}

function appendTurnMessages(
    messages: string[],
    previousSnapshot: PartySnapshot | null,
    currentSnapshot: PartySnapshot,
): void {
    const previousActiveId = previousSnapshot?.turn.order[previousSnapshot.turn.currentIndex];
    const currentActiveId = currentSnapshot.turn.order[currentSnapshot.turn.currentIndex];
    if (!currentActiveId || currentActiveId === previousActiveId) return;

    if (currentSnapshot?.state !== SessionState.Started) return;

    const currentActivePlayer = currentSnapshot.players.find((player) => player.attributes.id === currentActiveId);
    if (currentActivePlayer) {
        messages.push(`Tour de ${currentActivePlayer.attributes.name}.`);
    }
}

function appendCombatMessages(
    messages: string[],
    previousSnapshot: PartySnapshot | null,
    currentSnapshot: PartySnapshot,
): void {
    const previousPhase = previousSnapshot?.turn.phase;
    const currentPhase = currentSnapshot.turn.phase;

    if (previousPhase !== TurnPhase.Combat && currentPhase === TurnPhase.Combat && currentSnapshot.combat) {
        const player1 = currentSnapshot.players.find(p => p.attributes.id === currentSnapshot.combat?.p1Id);
        const player2 = currentSnapshot.players.find(p => p.attributes.id === currentSnapshot.combat?.p2Id);

        if (player1 && player2) {
            messages.push(`Combat entre ${player1.attributes.name} et ${player2.attributes.name}.`);
        }
    }

    const feedback = currentSnapshot.combatFeedback;
    const previousFeedback = previousSnapshot?.combatFeedback;
    if (feedback && feedback.id !== previousFeedback?.id) {
        const resultMessage = formatCombatResultMessage(currentSnapshot, feedback);
        if (resultMessage) {
            messages.push(resultMessage);
        }
    }
}

function formatCombatResultMessage(
    snapshot: PartySnapshot,
    feedback: { p1Id: string; p2Id: string; result: { winnerId: string | null; endedByAbandon: boolean } },
): string | null {
    const player1 = snapshot.players.find(p => p.attributes.id === feedback.p1Id);
    const player2 = snapshot.players.find(p => p.attributes.id === feedback.p2Id);

    if (!player1 || !player2) return null;

    const winnerId = feedback.result.winnerId;
    if (winnerId === null) {
        return `Le combat entre ${player1.attributes.name} et ${player2.attributes.name} se termine par une égalité.`;
    }

    const winner = winnerId === player1.attributes.id ? player1 : player2;
    const loser = winnerId === player1.attributes.id ? player2 : player1;

    if (feedback.result.endedByAbandon) {
        return `${winner.attributes.name} remporte le combat contre ${loser.attributes.name} par abandon.`;
    }

    return `${winner.attributes.name} remporte le combat contre ${loser.attributes.name}.`;
}

function appendRosterMessages(
    messages: string[],
    previousSnapshot: PartySnapshot | null,
    currentSnapshot: PartySnapshot,
    currentPlayerId: string | null,
): void {
    const previousPlayersById = new Map(previousSnapshot?.players.map((player) => [player.attributes.id, player] as const) ?? []);
    for (const player of currentSnapshot.players) {
        const previousPlayer = previousPlayersById.get(player.attributes.id);
        if (!previousPlayer && player.attributes.id !== currentPlayerId) {
            messages.push(`${player.attributes.name} a rejoint la partie.`);
        }
        if (!previousPlayer?.state.abandoned && player.state.abandoned) {
            messages.push(`${player.attributes.name} a abandonné.`);
        }
    }
}

function appendFlagMessages(
    messages: string[],
    previousSnapshot: PartySnapshot | null,
    currentSnapshot: PartySnapshot,
): void {
    const previousHolder = previousSnapshot ? findFlagHolder(previousSnapshot) : undefined;
    const currentHolder = findFlagHolder(currentSnapshot);
    if (!currentHolder || previousHolder?.attributes.id === currentHolder.attributes.id) {
        return;
    }

    if (!previousHolder) {
        messages.push(`${currentHolder.attributes.name} a ramassé le drapeau.`);
        return;
    }

    messages.push(`${currentHolder.attributes.name} a reçu le drapeau de ${previousHolder.attributes.name}.`);
}

function appendBuffMessages(
    messages: string[],
    previousSnapshot: PartySnapshot | null,
    currentSnapshot: PartySnapshot,
): void {
    const currentBuff = currentSnapshot.buff;
    const previousBuff = previousSnapshot?.buff;

    if (!currentBuff) return;

    if (previousBuff?.pId === currentBuff.pId &&
        previousBuff?.sanctuaryPos?.row === currentBuff.sanctuaryPos?.row &&
        previousBuff?.sanctuaryPos?.col === currentBuff.sanctuaryPos?.col) {
        return;
    }

    const player = currentSnapshot.players.find(p => p.attributes.id === currentBuff.pId);
    if (player) {
        messages.push(`${player.attributes.name} a interagi avec un sanctuaire.`);
    }
}

function findFlagHolder(snapshot: PartySnapshot): PartyPlayer | undefined {
    return snapshot.players.find((player) => !player.state.abandoned && !!player.state.carriedFlag);
}
