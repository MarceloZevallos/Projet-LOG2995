import { Injectable } from '@angular/core';
import { Grid } from '@app/classes/grid';
import {
    BASE_COLOR,
    ICE_COLOR,
    MODE_IDS,
    PREVIEW_IMAGE_SCALE,
    SIZE_IDS,
    TILE_IDS,
    WALL_COLOR,
    WATER_COLOR,
} from '@app/constants/board-mapping.constants';
import { TileId } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { GameObjects, GridCoord } from '@common/game';

type SpawnPoint = GridCoord;

const SPAWN_MARKER_COLOR = '#f2c94c';
const SPAWN_MARKER_INNER_COLOR = '#6b4e00';

const MAX_SPAWN_OUTER_SIZE = 4;
const MAX_SPAWN_INNER_SIZE = 2;
const SPAWN_OUTER_SIZE_RATIO = 0.75;
const SPAWN_INNER_SIZE_RATIO = 0.35;

export interface CreateGamePayload {
    name: string;
    description: string;
    size: number;
    mode: number;
    grid: number[][];
    objects: GameObjects;
    previewImage: string;
}

@Injectable({
    providedIn: 'root',
})
export class BoardPayloadService {
    boardToPayload(board: Board): CreateGamePayload {
        const tileIdGrid = this.tilesToNumbers(board.grid);
        const spawnPoints: SpawnPoint[] = [];
        board.grid.cells.forEach(cellRow => {
            cellRow.forEach(cell => {
                if (cell.object && cell.object.texture === SPAWN) {
                    const spawnPoint: SpawnPoint = { row: cell.x, col: cell.y };
                    spawnPoints.push(spawnPoint);
                }
            });
        });

        const payload: CreateGamePayload = {
            name: board.name,
            description: board.description,
            size: SIZE_IDS[board.size],
            mode: MODE_IDS[board.mode],
            grid: tileIdGrid,
            previewImage: this.generatePreviewImage(tileIdGrid, spawnPoints),
            objects: { spawn: spawnPoints },
        };
        return payload;
    }

    private tilesToNumbers(grid: Grid): number[][] {
        const tileIdGrid: number[][] = [];
        grid.cells.forEach(row => {
            const tileIdRow: number[] = [];
            row.forEach(cell => {
                const tileId = TILE_IDS[cell.texture as keyof typeof TILE_IDS] ?? TileId.Base;
                tileIdRow.push(tileId);
            });
            tileIdGrid.push(tileIdRow);
        });
        return tileIdGrid;
    }

    private generatePreviewImage(grid: number[][], spawnPoints: SpawnPoint[] = []): string {
        const size = grid.length;
        const canvas = document.createElement('canvas');

        canvas.width = size * PREVIEW_IMAGE_SCALE;
        canvas.height = size * PREVIEW_IMAGE_SCALE;

        const context = canvas.getContext('2d');
        if (!context) return '';

        for (let row = 0; row < size; row++) {
            for (let col = 0; col < size; col++) {
                const tileId = grid[row][col];

                if (tileId === TileId.Wall) context.fillStyle = WALL_COLOR;
                else if (tileId === TileId.Water) context.fillStyle = WATER_COLOR;
                else if (tileId === TileId.Base) context.fillStyle = BASE_COLOR;
                else if (tileId === TileId.Ice) context.fillStyle = ICE_COLOR;

                context.fillRect(col * PREVIEW_IMAGE_SCALE, row * PREVIEW_IMAGE_SCALE, PREVIEW_IMAGE_SCALE, PREVIEW_IMAGE_SCALE);
            }
        }

        this.drawSpawnMarkers(context, spawnPoints);
        return canvas.toDataURL('image/png');
    }

    private drawSpawnMarkers(context: CanvasRenderingContext2D, spawnPoints: SpawnPoint[]): void {
        const outerSize = Math.max(MAX_SPAWN_OUTER_SIZE, Math.floor(PREVIEW_IMAGE_SCALE * SPAWN_OUTER_SIZE_RATIO));
        const innerSize = Math.max(MAX_SPAWN_INNER_SIZE, Math.floor(PREVIEW_IMAGE_SCALE * SPAWN_INNER_SIZE_RATIO));
        const outerOffset = Math.floor((PREVIEW_IMAGE_SCALE - outerSize) / 2);
        const innerOffset = Math.floor((PREVIEW_IMAGE_SCALE - innerSize) / 2);

        for (const spawnPoint of spawnPoints) {
            const x = spawnPoint.row * PREVIEW_IMAGE_SCALE;
            const y = spawnPoint.col * PREVIEW_IMAGE_SCALE;

            context.fillStyle = SPAWN_MARKER_COLOR;
            context.fillRect(x + outerOffset, y + outerOffset, outerSize, outerSize);

            context.fillStyle = SPAWN_MARKER_INNER_COLOR;
            context.fillRect(x + innerOffset, y + innerOffset, innerSize, innerSize);
        }
    }
}
