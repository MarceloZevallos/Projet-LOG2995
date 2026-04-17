import { Injectable } from '@angular/core';
import { Grid } from '@app/classes/grid';
import {
    BASE,
    BASE_COLOR,
    FLAG,
    ICE,
    ICE_COLOR,
    MODE_IDS,
    PREVIEW_IMAGE_SCALE,
    PREVIEW_OBJECT_SIZE_RATIO,
    SIZE_IDS,
    SPAWN,
    TILE_IDS,
    WALL,
    WALL_COLOR,
    WATER,
    WATER_COLOR,
} from '@app/constants/board-mapping.constants';
import { ObjectTexture, TileId } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { SANCTUARY_ATTACK, SANCTUARY_HEALTH } from '@app/interfaces/board-payload';
import { GameObjects, GridCoord } from '@common/game';

type SpawnPoint = GridCoord;
type LoadedPreviewAssets = Map<string, HTMLImageElement>;
const PNG_MIME_TYPE = 'image/png';
const SVG_MIME_TYPE = 'data:image/svg+xml;charset=UTF-8,';
const SPAWN_OBJECT_PATH = `assets/objects/${SPAWN}.png`;
const FLAG_OBJECT_PATH = `assets/objects/${FLAG}.png`;
const SANCTUARY_ATTACK_OBJECT_PATH = `assets/objects/${ObjectTexture.SanctuaryAttack}.png`;
const SANCTUARY_HEALTH_OBJECT_PATH = `assets/objects/${ObjectTexture.SanctuaryHealth}.png`;
const SANCTUARY_SIZE_IN_TILES = 2;
const FLAG_COLOR = '#ffb703';
const SANCTUARY_ATTACK_COLOR = '#ff6b6b';
const SANCTUARY_HEALTH_COLOR = '#4ecdc4';

interface PreviewObjects {
    spawnPoints: SpawnPoint[];
    flagPoints: GridCoord[];
    attackSanctuaries: GridCoord[];
    healthSanctuaries: GridCoord[];
}

interface CreateGamePayload {
    name: string;
    description: string;
    size: number;
    mode: number;
    isHidden: boolean;
    grid: number[][];
    objects: GameObjects;
    previewImage: string;
}

@Injectable({
    providedIn: 'root',
})
export class BoardPayloadService {
    async boardToPayload(board: Board): Promise<CreateGamePayload> {
        const tileIdGrid = this.tilesToNumbers(board.grid);
        const spawnPoints = this.getObjectsPositions(board, SPAWN);
        const flagPositions = this.getObjectsPositions(board, FLAG);
        const attackSanctuaries: GridCoord[] = [];
        const healthSanctuaries: GridCoord[] = [];
        board.grid.cells.forEach(cellRow => {
            cellRow.forEach(cell => {
                if (cell.object && cell.object.texture === SANCTUARY_ATTACK) {
                    const attackSanctuary: GridCoord = { row: cell.x, col: cell.y };
                    attackSanctuaries.push(attackSanctuary);
                } else if (cell.object && cell.object.texture === SANCTUARY_HEALTH) {
                    const healthSanctuary: GridCoord = { row: cell.x, col: cell.y };
                    healthSanctuaries.push(healthSanctuary);
                }
            });
        });

        const payload: CreateGamePayload = {
            name: board.name,
            description: board.description,
            size: SIZE_IDS[board.size],
            mode: MODE_IDS[board.mode],
            isHidden: true,
            grid: tileIdGrid,
            previewImage: await this.generatePreviewImage(board, {
                spawnPoints,
                flagPoints: flagPositions,
                attackSanctuaries,
                healthSanctuaries,
            }),
            objects: {
                spawn: spawnPoints,
                attackSanctuaries,
                healthSanctuaries,
                flag: flagPositions,
            },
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

    private async generatePreviewImage(board: Board, previewObjects: PreviewObjects): Promise<string> {
        const size = board.grid.cells.length;
        if (size === 0) return '';

        const previewSize = size * PREVIEW_IMAGE_SCALE;
        try {
            return await this.renderPreviewImage(board, previewObjects, previewSize);
        } catch {
            return this.generateSvgFallbackImage(board, previewObjects, previewSize);
        }
    }

    private async renderPreviewImage(board: Board, previewObjects: PreviewObjects, previewSize: number): Promise<string> {
        const previewCanvas = document.createElement('canvas');
        previewCanvas.width = previewSize;
        previewCanvas.height = previewSize;

        const context = previewCanvas.getContext('2d');
        if (!context) {
            throw new Error('Preview canvas context unavailable');
        }

        context.imageSmoothingEnabled = false;
        const loadedAssets = await this.loadPreviewAssets(board, previewObjects);
        this.drawTileLayer(board, context, loadedAssets);
        this.drawSanctuaryLayer(context, previewObjects, loadedAssets);
        this.drawPointObjectLayer(context, previewObjects.spawnPoints, loadedAssets, SPAWN_OBJECT_PATH, 'Missing spawn image for preview');
        this.drawPointObjectLayer(context, previewObjects.flagPoints, loadedAssets, FLAG_OBJECT_PATH, 'Missing flag image for preview');

        return previewCanvas.toDataURL(PNG_MIME_TYPE);
    }

    private drawTileLayer(board: Board, context: CanvasRenderingContext2D, loadedAssets: LoadedPreviewAssets): void {
        for (const row of board.grid.cells) {
            for (const cell of row) {
                const tileImage = loadedAssets.get(cell.path);
                if (!tileImage) {
                    throw new Error(`Missing tile image for preview: ${cell.path}`);
                }

                const x = cell.position.x * PREVIEW_IMAGE_SCALE;
                const y = cell.position.y * PREVIEW_IMAGE_SCALE;
                context.drawImage(tileImage, x, y, PREVIEW_IMAGE_SCALE, PREVIEW_IMAGE_SCALE);
            }
        }
    }

    private drawSanctuaryLayer(context: CanvasRenderingContext2D, previewObjects: PreviewObjects, loadedAssets: LoadedPreviewAssets): void {
        this.drawSanctuaryType(
            context,
            previewObjects.attackSanctuaries,
            loadedAssets.get(SANCTUARY_ATTACK_OBJECT_PATH),
            'Missing attack sanctuary image for preview',
        );
        this.drawSanctuaryType(
            context,
            previewObjects.healthSanctuaries,
            loadedAssets.get(SANCTUARY_HEALTH_OBJECT_PATH),
            'Missing health sanctuary image for preview',
        );
    }

    private drawSanctuaryType(
        context: CanvasRenderingContext2D,
        sanctuaryAnchors: GridCoord[],
        sanctuaryImage: HTMLImageElement | undefined,
        missingImageError: string,
    ): void {
        if (sanctuaryAnchors.length === 0) return;
        if (!sanctuaryImage) {
            throw new Error(missingImageError);
        }

        const sanctuarySize = PREVIEW_IMAGE_SCALE * SANCTUARY_SIZE_IN_TILES;
        for (const sanctuaryAnchor of sanctuaryAnchors) {
            const { x, y } = this.toPreviewPixels(sanctuaryAnchor);
            context.drawImage(sanctuaryImage, x, y, sanctuarySize, sanctuarySize);
        }
    }

    private drawPointObjectLayer(
        context: CanvasRenderingContext2D,
        points: GridCoord[],
        loadedAssets: LoadedPreviewAssets,
        objectPath: string,
        missingImageError: string,
    ): void {
        if (points.length === 0) return;
        const objectImage = loadedAssets.get(objectPath);
        if (!objectImage) {
            throw new Error(missingImageError);
        }

        const objectSize = PREVIEW_IMAGE_SCALE * PREVIEW_OBJECT_SIZE_RATIO;
        const offset = (PREVIEW_IMAGE_SCALE - objectSize) / 2;
        for (const point of points) {
            const { x, y } = this.toPreviewPixels(point);
            context.drawImage(objectImage, x + offset, y + offset, objectSize, objectSize);
        }
    }

    private async loadPreviewAssets(board: Board, previewObjects: PreviewObjects): Promise<LoadedPreviewAssets> {
        const assetPaths = new Set<string>();
        board.grid.cells.forEach(row => {
            row.forEach(cell => assetPaths.add(cell.path));
        });

        if (previewObjects.spawnPoints.length > 0) {
            assetPaths.add(SPAWN_OBJECT_PATH);
        }
        if (previewObjects.flagPoints.length > 0) {
            assetPaths.add(FLAG_OBJECT_PATH);
        }
        if (previewObjects.attackSanctuaries.length > 0) {
            assetPaths.add(SANCTUARY_ATTACK_OBJECT_PATH);
        }
        if (previewObjects.healthSanctuaries.length > 0) {
            assetPaths.add(SANCTUARY_HEALTH_OBJECT_PATH);
        }

        const loadedEntries = await Promise.all(
            [...assetPaths].map(async (path) => [path, await this.loadImage(path)] as const),
        );

        return new Map<string, HTMLImageElement>(loadedEntries);
    }

    private loadImage(path: string): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.decoding = 'sync';
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error(`Failed to load preview asset: ${path}`));
            image.src = path;
        });
    }

    private generateSvgFallbackImage(board: Board, previewObjects: PreviewObjects, previewSize: number): string {
        const previewParts = [
            `<svg xmlns="http://www.w3.org/2000/svg" width="${previewSize}" height="${previewSize}" viewBox="0 0 ${previewSize} ${previewSize}">`,
            '<style>rect,circle{shape-rendering:crispEdges}</style>',
        ];

        for (const row of board.grid.cells) {
            for (const cell of row) {
                const x = cell.position.x * PREVIEW_IMAGE_SCALE;
                const y = cell.position.y * PREVIEW_IMAGE_SCALE;
                previewParts.push(this.createSvgTile(cell.texture, x, y, PREVIEW_IMAGE_SCALE));
            }
        }

        const sanctuarySize = PREVIEW_IMAGE_SCALE * SANCTUARY_SIZE_IN_TILES;
        for (const sanctuaryAnchor of previewObjects.attackSanctuaries) {
            const { x, y } = this.toPreviewPixels(sanctuaryAnchor);
            previewParts.push(this.createSvgSanctuary(x, y, sanctuarySize, SANCTUARY_ATTACK_COLOR));
        }
        for (const sanctuaryAnchor of previewObjects.healthSanctuaries) {
            const { x, y } = this.toPreviewPixels(sanctuaryAnchor);
            previewParts.push(this.createSvgSanctuary(x, y, sanctuarySize, SANCTUARY_HEALTH_COLOR));
        }

        for (const spawnPoint of previewObjects.spawnPoints) {
            const { x, y } = this.toPreviewPixels(spawnPoint);
            const objectSize = PREVIEW_IMAGE_SCALE * PREVIEW_OBJECT_SIZE_RATIO;
            const offset = (PREVIEW_IMAGE_SCALE - objectSize) / 2;
            previewParts.push(this.createSvgSpawn(x + offset, y + offset, objectSize));
        }
        for (const flagPoint of previewObjects.flagPoints) {
            const { x, y } = this.toPreviewPixels(flagPoint);
            const objectSize = PREVIEW_IMAGE_SCALE * PREVIEW_OBJECT_SIZE_RATIO;
            const offset = (PREVIEW_IMAGE_SCALE - objectSize) / 2;
            previewParts.push(this.createSvgFlag(x + offset, y + offset, objectSize));
        }

        previewParts.push('</svg>');
        return `${SVG_MIME_TYPE}${encodeURIComponent(previewParts.join(''))}`;
    }

    private createSvgTile(texture: string, x: number, y: number, size: number): string {
        const fill = this.getFallbackTileColor(texture);
        return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${fill}" />`;
    }

    private createSvgSpawn(x: number, y: number, size: number): string {
        const center = size / 2;
        const radius = size / 2;
        return `<circle cx="${x + center}" cy="${y + center}" r="${radius}" fill="#f4d03f" stroke="#6d4c14" stroke-width="1" />`;
    }

    private createSvgFlag(x: number, y: number, size: number): string {
        const centerX = x + size / 2;
        const topY = y;
        const rightX = x + size;
        const bottomY = y + size;
        const leftX = x;
        const middleY = y + size / 2;
        const points = `${centerX},${topY} ${rightX},${middleY} ${centerX},${bottomY} ${leftX},${middleY}`;
        return `<polygon points="${points}" fill="${FLAG_COLOR}" stroke="#6d4c14" stroke-width="1" />`;
    }

    private createSvgSanctuary(x: number, y: number, size: number, fill: string): string {
        return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${fill}" fill-opacity="0.75" stroke="#1f2933" stroke-width="1" />`;
    }

    private getFallbackTileColor(texture: string): string {
        switch (texture) {
            case WATER:
                return WATER_COLOR;
            case ICE:
                return ICE_COLOR;
            case WALL:
                return WALL_COLOR;
            case BASE:
            default:
                return BASE_COLOR;
        }
    }

    private toPreviewPixels(coord: GridCoord): { x: number; y: number } {
        return {
            x: coord.row * PREVIEW_IMAGE_SCALE,
            y: coord.col * PREVIEW_IMAGE_SCALE,
        };
    }

    getObjectsPositions(board: Board, textureType: ObjectTexture): GridCoord[] {
        const objects: GridCoord[] = [];
        board.grid.cells.forEach(cellRow => {
            cellRow.forEach(cell => {
                if (cell.object && cell.object.texture === textureType) {
                    const spawnPoint: SpawnPoint = { row: cell.x, col: cell.y };
                    objects.push(spawnPoint);
                }
            });
        });
        return objects;
    }
}
