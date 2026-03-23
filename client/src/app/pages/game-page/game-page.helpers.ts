import { WritableSignal } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { ICE, WALL, WATER } from '@app/constants/board-mapping.constants';
import { TileId } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { SelectorService } from '@app/services/editor/selector.service';
import { GameSocketService } from '@app/services/socket/game-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { GridCoord } from '@common/game';
import { PartyPlayer, PartySnapshot, SessionState } from '@common/party';

export const SNAPSHOT_WAIT_ATTEMPTS = 20;
export const SNAPSHOT_WAIT_DELAY_MS = 250;
export const MAX_MESSAGE_HISTORY = 24;

interface BoardLoadDependencies {
    editBoardService: EditBoardService;
    selectorService: SelectorService;
    notificationService: NotificationService;
}

interface BoardLoadTargets {
    boardSignal: WritableSignal<Board>;
    spawnPointsSignal: WritableSignal<GridCoord[]>;
}

export function buildOrderedPlayers(snapshot: PartySnapshot | null): PartyPlayer[] {
    if (!snapshot) return [];

    const playersById = new Map(snapshot.players.map((player) => [player.attributes.id, player] as const));
    const ordered = snapshot.turn.order
        .map((playerId) => playersById.get(playerId))
        .filter((player): player is PartyPlayer => !!player);
    const remaining = snapshot.players.filter((player) => !snapshot.turn.order.includes(player.attributes.id));
    return [...ordered, ...remaining];
}

export function countConnectedPlayers(snapshot: PartySnapshot | null): number {
    return snapshot?.players.filter((player) => !player.state.abandoned).length ?? 0;
}

export function serializeBoardGrid(board: Board): number[][] {
    return board.grid.cells.map((column) => column.map((cell) => getTileId(cell.texture)));
}

export async function loadGameBoard(
    gameId: string,
    dependencies: BoardLoadDependencies,
    targets: BoardLoadTargets,
): Promise<boolean> {
    const { editBoardService, selectorService, notificationService } = dependencies;
    const { boardSignal, spawnPointsSignal } = targets;
    editBoardService.boardId = gameId;
    const board = await editBoardService.getBoard();
    if (!board) {
        notificationService.showError('Impossible de charger la carte de la partie.');
        return false;
    }

    boardSignal.set(board);
    const objects = editBoardService.objects ?? { spawn: [] };
    selectorService.initItemsEdit(boardSignal(), objects);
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
    for (const column of board.grid.cells) {
        for (const cell of column) {
            cell.isUnusedSpawnPoint = false;
            if (cell.isAvatar) {
                cell.updateObject(cell.object);
            }
        }
    }

    const occupiedKeys = new Set(
        snapshot.players
            .filter((player) => !player.state.abandoned)
            .map((player) => positionToKey(player.state.position)),
    );

    for (const spawnPoint of spawnPoints) {
        const cell = board.grid.cells[spawnPoint.col]?.[spawnPoint.row];
        if (!cell) continue;
        cell.isUnusedSpawnPoint = !occupiedKeys.has(positionToKey(spawnPoint));
    }

    for (const player of snapshot.players) {
        if (player.state.abandoned) continue;
        const position = player.state.position;
        const cell = board.grid.cells[position.col]?.[position.row];
        if (cell) {
            cell.placeAvatar(player.attributes.avatar);
        }
    }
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

    const playerPosition = player.state.position;
    const targetPosition = target.state.position;
    const isSameColumn = playerPosition.col === targetPosition.col;
    const isSameRow = playerPosition.row === targetPosition.row;
    if (!isSameColumn && !isSameRow) return false;

    const isLeft = playerPosition.col - adjacentDistance === targetPosition.col;
    const isRight = playerPosition.col + adjacentDistance === targetPosition.col;
    const isBelow = playerPosition.row + adjacentDistance === targetPosition.row;
    const isAbove = playerPosition.row - adjacentDistance === targetPosition.row;

    return (isSameColumn && (isAbove || isBelow)) || (isSameRow && (isLeft || isRight));
}

export function collectSnapshotMessages(
    previousSnapshot: PartySnapshot | null,
    currentSnapshot: PartySnapshot,
    currentPlayerId: string | null,
): string[] {
    const messages: string[] = [];
    appendLifecycleMessages(messages, previousSnapshot, currentSnapshot);
    appendTurnMessages(messages, previousSnapshot, currentSnapshot);
    appendRosterMessages(messages, previousSnapshot, currentSnapshot, currentPlayerId);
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
        default:
            return TileId.Base;
    }
}

function positionToKey(position: GridCoord): string {
    return `${position.row}:${position.col}`;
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

    const currentActivePlayer = currentSnapshot.players.find((player) => player.attributes.id === currentActiveId);
    if (currentActivePlayer) {
        messages.push(`Tour de ${currentActivePlayer.attributes.name}.`);
    }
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
