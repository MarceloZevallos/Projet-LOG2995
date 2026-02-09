import { getSpawnLimitsByGridSize } from '@app/services/game/spawn-limits';
import { Injectable } from '@nestjs/common';
/*
 * Code crée par Marcelo servant à verfier des cas de la grille.
 * CE CODE CONSIDERE QUE LE GRID EST UN TABLEAU 2D DE INTEGER.
 */
enum TileType {
    Empty = 0,
    Terrain = 1,
    Wall = 2,
    Water = 3,
}

type Coord = {
    r: number;
    c: number;
};

type BfsContext = {
    grid: number[][];
    visited: boolean[][];
    queue: Coord[];
    rows: number;
    cols: number;
};

type InvalidReason = { code: string; detail?: string };
type SpawnPoint = { row: number; col: number };
type GameObjects = { spawn: SpawnPoint[] };

const SAMPLE_LIMIT = 5;
const DIRECTIONS: Coord[] = [
    { r: -1, c: 0 },
    { r: 1, c: 0 },
    { r: 0, c: -1 },
    { r: 0, c: 1 },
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

function getGridDimensions(grid: number[][]): { rows: number; cols: number } {
    const rows = grid.length;
    const cols = rows > 0 ? grid[0].length : 0;
    return { rows, cols };
}

function findFirstTerrain(grid: number[][], rows: number, cols: number): Coord | null {
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (isTerrain(grid[r][c])) return { r, c };
        }
    }
    return null;
}

function initVisited(rows: number, cols: number): boolean[][] {
    return Array.from({ length: rows }, () => new Array(cols).fill(false));
}

function isInBounds(size: number, row: number, col: number): boolean {
    return row >= 0 && col >= 0 && row < size && col < size;
}

function isWall(grid: number[][], row: number, col: number): boolean {
    return grid[row][col] === TileType.Wall;
}

function findValidSpawn(spawnPoints: SpawnPoint[], size: number): SpawnPoint | null {
    return spawnPoints.find((sp) => isInBounds(size, sp.row, sp.col)) ?? null;
}

function bfsWalkable(grid: number[][], start: SpawnPoint, size: number): boolean[][] {
    const visited: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    const queue: [number, number][] = [[start.row, start.col]];
    visited[start.row][start.col] = true;

    for (const [r, c] of queue) {
        for (const [dr, dc] of WALK_DIRECTIONS) {
            const nr = r + dr;
            const nc = c + dc;
            if (!isInBounds(size, nr, nc)) continue;
            if (visited[nr][nc]) continue;
            if (isWall(grid, nr, nc)) continue;
            visited[nr][nc] = true;
            queue.push([nr, nc]);
        }
    }

    return visited;
}

function collectUnreachable(grid: number[][], visited: boolean[][], rows: number, cols: number): { unreachableCount: number; sample?: Coord[] } {
    let unreachableCount = 0;
    const sample: Coord[] = [];

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (!isTerrain(grid[r][c]) || visited[r][c]) continue;
            unreachableCount++;
            if (sample.length < SAMPLE_LIMIT) sample.push({ r, c });
        }
    }

    return { unreachableCount, sample: sample.length ? sample : undefined };
}

function visitPath(ctx: BfsContext, directions: Coord[]): void {
    const { grid, visited, queue, rows, cols } = ctx;
    while (queue.length > 0) {
        const current = queue.shift();

        for (const dir of directions) {
            const neighborR = current.r + dir.r;
            const neighborC = current.c + dir.c;

            if (neighborR < 0 || neighborR >= rows || neighborC < 0 || neighborC >= cols) continue;
            if (visited[neighborR][neighborC]) continue;
            if (!isTerrain(grid[neighborR][neighborC])) continue;

            visited[neighborR][neighborC] = true;
            queue.push({ r: neighborR, c: neighborC });
        }
    }
}

export function validateTerrainCoverage(grid: number[][]): { ok: boolean; coverage: number } {
    const { rows, cols } = getGridDimensions(grid);
    const total = rows * cols;

    if (total === 0) return { ok: false, coverage: 0 };

    let terrainCount = 0;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (isTerrain(grid[r][c])) terrainCount++;
        }
    }

    const coverage = terrainCount / total;
    const half = 0.5;
    return { ok: coverage > half, coverage };
}

export function validateTerrainAccessibility(grid: number[][]): { ok: boolean; unreachableCount: number; sample?: Coord[] } {
    const { rows, cols } = getGridDimensions(grid);

    if (rows === 0 || cols === 0) return { ok: false, unreachableCount: 0 };

    const start = findFirstTerrain(grid, rows, cols);
    if (!start) return { ok: false, unreachableCount: 0 };

    const visited = initVisited(rows, cols);
    const queue: Coord[] = [start];
    visited[start.r][start.c] = true;

    visitPath({ grid, visited, queue, rows, cols }, DIRECTIONS);

    const { unreachableCount, sample } = collectUnreachable(grid, visited, rows, cols);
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
        const total = grid.length * grid[0].length;
        if (!total) return [{ code: 'grid_invalid', detail: 'empty grid' }];

        const terrainCount = grid.flat().filter((v) => isTerrain(v)).length;
        const ratio = terrainCount / total;
        const HALF = 0.5;
        const ROUND = 100;

        if (ratio < HALF) {
            return [{ code: 'grid_terrain_coverage', detail: `terrain=${Math.round(ratio * ROUND)}% (<50%)` }];
        }

        return [];
    }

    private verifySpawns(grid: number[][], spawnPoints: SpawnPoint[]): InvalidReason[] {
        const number = spawnPoints.length;
        const limits = getSpawnLimitsByGridSize(grid.length);
        const min = limits.min;
        const max = limits.max;

        const size = grid.length;
        const seen = new Set<string>();

        const countReasons =
            number < min || number > max
                ? [{ code: 'spawn_count', detail: `got=${number}, expected=[${min}..${max}]` }]
                : [];

        let reasons = [...countReasons];

        for (const sp of spawnPoints) {
            const outOfBounds = !isInBounds(size, sp.row, sp.col);
            const key = `${sp.row},${sp.col}`;
            const isDuplicate = seen.has(key);
            if (!isDuplicate) seen.add(key);
            const onWall = !outOfBounds && isWall(grid, sp.row, sp.col);

            const spawnIssues = [
                ...(outOfBounds ? [{ code: 'spawn_out_of_bounds', detail: `row=${sp.row}, col=${sp.col}` }] : []),
                ...(isDuplicate ? [{ code: 'spawn_out_of_bounds', detail: `row=${sp.row}` }] : []),
                ...(onWall ? [{ code: 'spawn_on_wall', detail: key }] : []),
            ];

            if (spawnIssues.length) reasons = reasons.concat(spawnIssues);
        }

        return reasons;
    }


    private verifyAccessibility(grid: number[][], spawnPoints: SpawnPoint[]): InvalidReason[] {
        if (spawnPoints.length === 0) return [];

        const size = grid.length;
        const walkable = (r: number, c: number) => !isWall(grid, r, c);

        const start = findValidSpawn(spawnPoints, size);
        if (!start) return [];

        if (!walkable(start.row, start.col)) {
            return [{ code: 'grid_not_accessible', detail: 'start spawn is not walkable' }];
        }

        const visited = bfsWalkable(grid, start, size);
        return this.verifyGridAccessibility(size, walkable, visited);
    }

    verifyGridAccessibility(size: number, walkable: (r: number, c: number) => boolean, visited: boolean[][]) {
        let unreachable = 0;
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (walkable(r, c) && !visited[r][c]) unreachable++;
            }
        }

        if (unreachable > 0) {
            return [{ code: 'grid_not_accessible', detail: `unreachable_walkable=${unreachable}` }];
        }
        return [];
    }
}
