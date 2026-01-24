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
