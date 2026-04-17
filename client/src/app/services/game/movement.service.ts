import { inject, Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { MinHeap } from '@app/classes/min-heap';
import { DOOR_CLOSED, WALL } from '@app/constants/board-mapping.constants';
import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GridCoord } from '@common/game';
import { PartyPlayer } from '@common/party';
import { Direction } from './movement.types';

interface HeapNode {
    pos: GridCoord;
    dist: number;
}

const DIRECTION_VECTORS: Record<Direction, GridCoord> = {
    [Direction.Up]: { row: 0, col: -1 },
    [Direction.Down]: { row: 0, col: 1 },
    [Direction.Left]: { row: -1, col: 0 },
    [Direction.Right]: { row: 1, col: 0 },
};

@Injectable({
    providedIn: 'root',
})
export class MovementService {
    private readonly directions: GridCoord[] = Object.values(DIRECTION_VECTORS);
    private readonly sanctuaryService = inject(SanctuaryService);

    calculateReachableTiles(player: PartyPlayer, grid: Grid): void {
        if (player.state.movementLeft === undefined) {
            player.state.movementLeft = player.attributes.stats.speed;
        }
        const distances = new Map<string, number>();
        const heap = new MinHeap<HeapNode>();

        grid.resetReachable();

        const startKey = this.positionToKey(player.state.position);

        distances.set(startKey, 0);
        heap.enqueue(0, { pos: player.state.position, dist: 0 });

        while (!heap.isEmpty()) {
            const node = heap.dequeue();
            if (!node) continue;

            const { pos, dist } = node;

            if (dist > player.state.movementLeft) continue;

            if (dist >= 0) {
                grid.cells[pos.col][pos.row].setReachable();
            }

            for (const dir of this.directions) {
                const next: GridCoord = {
                    row: pos.row + dir.row,
                    col: pos.col + dir.col,
                };

                if (!this.isValidPosition(next, grid)) continue;

                const cell = grid.cells[next.col][next.row];
                if (!this.isTileWalkable(cell, grid)) continue;

                const newDist = dist + cell.getMovementCost();
                if (newDist > player.state.movementLeft) continue;

                const key = this.positionToKey(next);

                if (newDist < (distances.get(key) ?? Infinity)) {
                    distances.set(key, newDist);
                    heap.enqueue(newDist, { pos: next, dist: newDist });
                }
            }
        }
    }

    isValidMove(from: GridCoord, to: GridCoord, grid: Grid, player: PartyPlayer): boolean {
        if (from.col === to.col && from.row === to.row) {
            return false;
        }
        if (player.state.movementLeft === undefined) {
            player.state.movementLeft = player.attributes.stats.speed;
        }
        const isAdjacentTile = Math.abs(to.col - from.col) + Math.abs(to.row - from.row) === 1;
        if (!isAdjacentTile) return false;

        if (!this.isValidPosition(to, grid)) return false;

        const targetCell = grid.cells[to.col][to.row];
        const hasEnoughMovement = targetCell.getMovementCost() <= player.state.movementLeft;

        return this.isTileWalkable(targetCell, grid) && hasEnoughMovement;
    }

    executeMove(player: PartyPlayer, direction: Direction, grid: Grid): boolean {
        const dirVec = DIRECTION_VECTORS[direction];
        const newPosition: GridCoord = {
            row: player.state.position.row + dirVec.row,
            col: player.state.position.col + dirVec.col,
        };

        if (!this.isValidMove(player.state.position, newPosition, grid, player)) return false;

        player.state.position = newPosition;
        if (player.state.movementLeft === undefined) {
            player.state.movementLeft = player.attributes.stats.speed;
        }
        player.state.movementLeft -= grid.cells[newPosition.col][newPosition.row].getMovementCost();

        return true;
    }

    resetMovementPoints(player: PartyPlayer): void {
        player.state.movementLeft = player.attributes.stats.speed;
    }

    private positionToKey(pos: GridCoord): string {
        return `${pos.row},${pos.col}`;
    }

    private isValidPosition(pos: GridCoord, grid: Grid): boolean {
        const withinHorizontalBounds = pos.col >= 0 && pos.col < grid.cells.length;
        const withinVerticalBounds = pos.row >= 0 && pos.row < grid.cells[0].length;
        return withinHorizontalBounds && withinVerticalBounds;
    }

    private isTileWalkable(cell: Cell, grid: Grid): boolean {
        return cell.texture !== WALL && !cell.isAvatar &&
            cell.texture !== DOOR_CLOSED && !this.sanctuaryService.isUnderSanctuary(cell, grid);
    }
    getDirectionVector(direction: Direction): GridCoord {
        return {
            [Direction.Up]: { col: -1, row: 0 },
            [Direction.Down]: { col: 1, row: 0 },
            [Direction.Left]: { col: 0, row: -1 },
            [Direction.Right]: { col: 0, row: 1 },
        }[direction];
    }
}
