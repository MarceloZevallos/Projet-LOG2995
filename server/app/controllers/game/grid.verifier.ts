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

function isTerrain(tile: number): boolean {
    return tile === TileType.Terrain;
}

function visitPath(ctx: BfsContext, directions: Coord[]): void {
    const { grid, visited, queue, rows, cols } = ctx;
    while (queue.length > 0) {
        const current = queue.shift() as Coord;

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
    const rows = grid.length;
    const cols = rows > 0 ? grid[0].length : 0;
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
    const rows = grid.length;
    const cols = rows > 0 ? grid[0].length : 0;

    if (rows === 0 || cols === 0) return { ok: false, unreachableCount: 0 };

    let start: Coord | null = null;
    //const terrainCount = 0;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (isTerrain(grid[r][c])) {
                //terrainCount++;
                if (!start) start = { r, c };
            }
        }
    }

    if (!start) return { ok: false, unreachableCount: 0 };

    const visited: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));
    const queue: Coord[] = [start];

    visited[start.r][start.c] = true;

    const directions: Coord[] = [
        { r: -1, c: 0 },
        { r: 1, c: 0 },
        { r: 0, c: -1 },
        { r: 0, c: 1 },
    ];

    visitPath({ grid, visited, queue, rows, cols }, directions);

    let unreachableCount = 0;
    const sample: Coord[] = [];

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (isTerrain(grid[r][c]) && !visited[r][c]) {
                unreachableCount++;
                const LIMIT_SAMPLE = 5;
                if (sample.length < LIMIT_SAMPLE) sample.push({ r, c });
            }
        }
    }

    return { ok: unreachableCount === 0, unreachableCount, sample: sample.length ? sample : undefined };
}

@Injectable()
export class GridVerifier {
    verify(grid: number[][], objects?: Partial<GameObjects>): InvalidReason[] {
        const reasons: InvalidReason[] = [];
        const spawnPoints = Array.isArray(objects?.spawn) ? objects.spawn : [];

        reasons.push(...this.verifyTerrainCoverage(grid));
        reasons.push(...this.verifySpawns(grid, spawnPoints));
        reasons.push(...this.verifyAccessibility(grid, spawnPoints));

        return reasons;
    }

    private verifyTerrainCoverage(grid: number[][]): InvalidReason[] {
        const total = grid.length * grid[0].length;
        if (!total) return [{ code: 'grid_invalid', detail: 'empty grid' }];

        const terrainCount = grid.flat().filter((v) => v === 1).length;
        const ratio = terrainCount / total;
        const HALF = 0.5;
        const ROUND = 100;

        if (ratio < HALF) {
            return [{ code: 'grid_terrain_coverage', detail: `terrain=${Math.round(ratio * ROUND)}% (<50%)` }];
        }

        return [];
    }

    private verifySpawns(grid: number[][], spawnPoints: SpawnPoint[]): InvalidReason[] {
        const reasons: InvalidReason[] = [];

        const number = spawnPoints.length;
        const MIN = 2;
        const MAX = 4;

        if (number < MIN || number > MAX) reasons.push({ code: 'spawn_count', detail: `got=${number}, expected=[2..4]` });

        const size = grid.length;
        const seen = new Set<string>();

        for (const sp of spawnPoints) {
            if (sp.row < 0 || sp.col < 0 || sp.row >= size || sp.col >= size) {
                reasons.push({ code: 'spawn_out_of_bounds', detail: `row=${sp.row}, col${sp.col}` });
            }

            const key = `${sp.row},${sp.col}`;
            if (seen.has(key)) reasons.push({ code: 'spawn_out_of_bounds', detail: `row=${sp.row}` });

            if (grid[sp.row][sp.col] === 2) reasons.push({ code: 'spawn_on_wall', detail: key });
        }
        return reasons;
    }

    private verifyAccessibility(grid: number[][], spawnPoints: SpawnPoint[]): InvalidReason[] {
        if (spawnPoints.length === 0) return [];

        const size = grid.length;
        const walkable = (r: number, c: number) => grid[r][c] !== 2;

        // Choisis un spawn valide comme point de départ BFS
        const start = spawnPoints.find((sp) => sp.row >= 0 && sp.col >= 0 && sp.row < size && sp.col < size);
        if (!start) return [];

        if (!walkable(start.row, start.col)) {
            return [{ code: 'grid_not_accessible', detail: 'start spawn is not walkable' }];
        }

        const visited: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
        const queue: [number, number][] = [[start.row, start.col]];
        visited[start.row][start.col] = true;

        const dirs: readonly (readonly [number, number])[] = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ];

        while (queue.length > 0) {
            const head = queue.shift();
            if (!head) break;
            const [r, c] = head;

            for (const [dr, dc] of dirs) {
                const nr = r + dr;
                const nc = c + dc;

                if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
                if (visited[nr][nc]) continue;
                if (!walkable(nr, nc)) continue;

                visited[nr][nc] = true;
                queue.push([nr, nc]);
            }
        }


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
