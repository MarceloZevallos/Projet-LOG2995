import { getSpawnLimitsByGridSize } from '@app/services/game/spawn-limits';
import { Injectable } from '@nestjs/common';

enum TileType {
    Empty = 0,
    Terrain = 1,
    Wall = 2,
    Water = 3,
}

interface Coord {
    row: number;
    col: number;
}

interface BfsContext {
    grid: number[][];
    visited: boolean[][];
    queue: Coord[];
    rowCount: number;
    columnCount: number;
}

interface InvalidReason {
    code: string;
    detail?: string;
}

interface SpawnPoint {
    row: number;
    col: number;
}

interface GameObjects {
    spawn: SpawnPoint[];
}

interface GridDimensions {
    rowCount: number;
    columnCount: number;
}

interface UnreachableSummary {
    unreachableCount: number;
    sample?: Coord[];
}

interface TerrainCoverageResult {
    ok: boolean;
    coverage: number;
}

interface TerrainAccessibilityResult {
    ok: boolean;
    unreachableCount: number;
    sample?: Coord[];
}

const SAMPLE_LIMIT = 5;
const MIN_TERRAIN_RATIO = 0.5;
const PERCENT_SCALE = 100;
const DIRECTIONS: Coord[] = [
    { row: -1, col: 0 },
    { row: 1, col: 0 },
    { row: 0, col: -1 },
    { row: 0, col: 1 },
];
const WALK_DIRECTIONS: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];

function isTerrain(tile: number): boolean {
    return tile !== TileType.Wall;
}

function getGridDimensions(grid: number[][]): GridDimensions {
    const rowCount = grid.length;
    const columnCount = rowCount > 0 ? grid[0].length : 0;
    return { rowCount, columnCount };
}

function findFirstTerrain(grid: number[][], rowCount: number, columnCount: number): Coord | null {
    for (let row = 0; row < rowCount; row++) {
        for (let col = 0; col < columnCount; col++) {
            if (isTerrain(grid[row][col])) return { row, col };
        }
    }
    return null;
}

function initVisited(rowCount: number, columnCount: number): boolean[][] {
    return Array.from({ length: rowCount }, () => new Array(columnCount).fill(false));
}

function isInBounds(size: number, row: number, col: number): boolean {
    return row >= 0 && col >= 0 && row < size && col < size;
}

function isWall(grid: number[][], row: number, col: number): boolean {
    return grid[row][col] === TileType.Wall;
}

function findValidSpawn(spawnPoints: SpawnPoint[], size: number): SpawnPoint | null {
    return spawnPoints.find((spawnPoint) => isInBounds(size, spawnPoint.row, spawnPoint.col)) ?? null;
}

function bfsWalkable(grid: number[][], start: SpawnPoint, size: number): boolean[][] {
    const visited: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    const queue: [number, number][] = [[start.row, start.col]];
    visited[start.row][start.col] = true;

    for (const [row, col] of queue) {
        for (const [dr, dc] of WALK_DIRECTIONS) {
            const nextRow = row + dr;
            const nextCol = col + dc;
            if (!isInBounds(size, nextRow, nextCol)) continue;
            if (visited[nextRow][nextCol]) continue;
            if (isWall(grid, nextRow, nextCol)) continue;
            visited[nextRow][nextCol] = true;
            queue.push([nextRow, nextCol]);
        }
    }

    return visited;
}

function collectUnreachable(grid: number[][], visited: boolean[][], rowCount: number, columnCount: number): UnreachableSummary {
    let unreachableCount = 0;
    const sampleCoordinates: Coord[] = [];

    for (let row = 0; row < rowCount; row++) {
        for (let col = 0; col < columnCount; col++) {
            if (!isTerrain(grid[row][col]) || visited[row][col]) continue;
            unreachableCount++;
            if (sampleCoordinates.length < SAMPLE_LIMIT) sampleCoordinates.push({ row, col });
        }
    }

    return { unreachableCount, sample: sampleCoordinates.length ? sampleCoordinates : undefined };
}

function visitPath(bfsContext: BfsContext, directions: Coord[]): void {
    const { grid, visited, queue, rowCount, columnCount } = bfsContext;
    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) continue;

        for (const dir of directions) {
            const neighborRow = current.row + dir.row;
            const neighborCol = current.col + dir.col;

            if (neighborRow < 0 || neighborRow >= rowCount || neighborCol < 0 || neighborCol >= columnCount) continue;
            if (visited[neighborRow][neighborCol]) continue;
            if (!isTerrain(grid[neighborRow][neighborCol])) continue;

            visited[neighborRow][neighborCol] = true;
            queue.push({ row: neighborRow, col: neighborCol });
        }
    }
}

export function validateTerrainCoverage(grid: number[][]): TerrainCoverageResult {
    const { rowCount, columnCount } = getGridDimensions(grid);
    const totalTileCount = rowCount * columnCount;

    if (totalTileCount === 0) return { ok: false, coverage: 0 };

    let terrainCount = 0;
    for (let row = 0; row < rowCount; row++) {
        for (let col = 0; col < columnCount; col++) {
            if (isTerrain(grid[row][col])) terrainCount++;
        }
    }

    const coverage = terrainCount / totalTileCount;
    return { ok: coverage > MIN_TERRAIN_RATIO, coverage };
}

export function validateTerrainAccessibility(grid: number[][]): TerrainAccessibilityResult {
    const { rowCount, columnCount } = getGridDimensions(grid);

    if (rowCount === 0 || columnCount === 0) return { ok: false, unreachableCount: 0 };

    const start = findFirstTerrain(grid, rowCount, columnCount);
    if (!start) return { ok: false, unreachableCount: 0 };

    const visited = initVisited(rowCount, columnCount);
    const queue: Coord[] = [start];
    visited[start.row][start.col] = true;

    visitPath({ grid, visited, queue, rowCount, columnCount }, DIRECTIONS);

    const { unreachableCount, sample } = collectUnreachable(grid, visited, rowCount, columnCount);
    return { ok: unreachableCount === 0, unreachableCount, sample };
}

@Injectable()
export class GridVerifier {
    verify(grid: number[][], objects?: Partial<GameObjects>): InvalidReason[] {
        const spawnPoints = Array.isArray(objects?.spawn) ? objects.spawn : [];

        return [
            ...this.verifyTerrainCoverage(grid),
            ...this.verifySpawns(grid, spawnPoints),
            ...this.verifyAccessibility(grid, spawnPoints),
        ];
    }

    private verifyTerrainCoverage(grid: number[][]): InvalidReason[] {
        const totalTileCount = grid.length * grid[0].length;
        if (!totalTileCount) return [{ code: 'grid_invalid', detail: 'empty grid' }];

        const terrainCount = grid.flat().filter((tileValue) => isTerrain(tileValue)).length;
        const terrainCoverageRatio = terrainCount / totalTileCount;

        if (terrainCoverageRatio < MIN_TERRAIN_RATIO) {
            return [{ code: 'grid_terrain_coverage', detail: `terrain=${Math.round(terrainCoverageRatio * PERCENT_SCALE)}% (<50%)` }];
        }

        return [];
    }

    private verifySpawns(grid: number[][], spawnPoints: SpawnPoint[]): InvalidReason[] {
        const spawnCount = spawnPoints.length;
        const limits = getSpawnLimitsByGridSize(grid.length);
        const minSpawnCount = limits.min;
        const maxSpawnCount = limits.max;

        const gridSize = grid.length;
        const seenSpawnPositions = new Set<string>();

        const countReasons =
            spawnCount < minSpawnCount || spawnCount > maxSpawnCount
                ? [{ code: 'spawn_count', detail: `got=${spawnCount}, expected=[${minSpawnCount}..${maxSpawnCount}]` }]
                : [];

        let reasons = [...countReasons];

        for (const spawnPoint of spawnPoints) {
            const outOfBounds = !isInBounds(gridSize, spawnPoint.row, spawnPoint.col);
            const spawnPositionKey = `${spawnPoint.row},${spawnPoint.col}`;
            const isDuplicate = seenSpawnPositions.has(spawnPositionKey);
            if (!isDuplicate) seenSpawnPositions.add(spawnPositionKey);
            const onWall = !outOfBounds && isWall(grid, spawnPoint.row, spawnPoint.col);

            const spawnIssues = [
                ...(outOfBounds ? [{ code: 'spawn_out_of_bounds', detail: `row=${spawnPoint.row}, col=${spawnPoint.col}` }] : []),
                ...(isDuplicate ? [{ code: 'spawn_out_of_bounds', detail: `row=${spawnPoint.row}` }] : []),
                ...(onWall ? [{ code: 'spawn_on_wall', detail: spawnPositionKey }] : []),
            ];

            if (spawnIssues.length) reasons = reasons.concat(spawnIssues);
        }

        return reasons;
    }


    private verifyAccessibility(grid: number[][], spawnPoints: SpawnPoint[]): InvalidReason[] {
        if (spawnPoints.length === 0) return [];

        const gridSize = grid.length;
        const walkable = (row: number, col: number) => !isWall(grid, row, col);

        const startingSpawnPoint = findValidSpawn(spawnPoints, gridSize);
        if (!startingSpawnPoint) return [];

        if (!walkable(startingSpawnPoint.row, startingSpawnPoint.col)) {
            return [{ code: 'grid_not_accessible', detail: 'start spawn is not walkable' }];
        }

        const visited = bfsWalkable(grid, startingSpawnPoint, gridSize);
        return this.verifyGridAccessibility(gridSize, walkable, visited);
    }

    private verifyGridAccessibility(size: number, walkable: (row: number, col: number) => boolean, visited: boolean[][]): InvalidReason[] {
        let unreachable = 0;
        for (let row = 0; row < size; row++) {
            for (let col = 0; col < size; col++) {
                if (walkable(row, col) && !visited[row][col]) unreachable++;
            }
        }

        if (unreachable > 0) {
            return [{ code: 'grid_not_accessible', detail: `unreachable_walkable=${unreachable}` }];
        }
        return [];
    }
}
