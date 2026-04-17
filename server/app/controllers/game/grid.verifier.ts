import { getSanctuaryLimitByGridSize, getSpawnLimitsByGridSize } from '@app/services/game/object-limits';
import { Injectable } from '@nestjs/common';

interface Coord {
    row: number;
    col: number;
}

interface InvalidReason {
    code: string;
    detail?: string;
}

interface GameObjects {
    spawn: Coord[];
    flag?: Coord[];
    attackSanctuaries: Coord[];
    healthSanctuaries: Coord[];
}

interface TerrainCoverageResult {
    ok: boolean;
    coverage: number;
}

const TILE_BASE_ID = 0;
const TILE_WATER_ID = 1;
const TILE_ICE_ID = 2;
const TILE_WALL_ID = 3;
const TILE_DOOR_CLOSED_ID = 4;
const TILE_DOOR_OPENED_ID = 5;
const MIN_TERRAIN_RATIO = 0.5;
const PERCENT_SCALE = 100;
const SAMPLE_LIMIT = 5;
const DIRECTIONS: Coord[] = [
    { row: -1, col: 0 },
    { row: 1, col: 0 },
    { row: 0, col: -1 },
    { row: 0, col: 1 },
];
const TERRAIN_TILES = new Set([TILE_BASE_ID, TILE_WATER_ID, TILE_ICE_ID]);

function coordKey(coord: Coord): string {
    return `${coord.row}:${coord.col}`;
}
function isInBounds(size: number, row: number, col: number): boolean {
    return row >= 0 && col >= 0 && row < size && col < size;
}

function getTileAt(grid: number[][], row: number, col: number): number {
    const gridRow = grid[col];
    return typeof gridRow?.[row] === 'number' ? gridRow[row] : TILE_WALL_ID;
}

function isWall(tile: number): boolean {
    return tile === TILE_WALL_ID;
}

function isDoor(tile: number): boolean {
    return tile === TILE_DOOR_CLOSED_ID || tile === TILE_DOOR_OPENED_ID;
}

function isTerrain(tile: number): boolean {
    return TERRAIN_TILES.has(tile);
}

function isWalkableWithoutSanctuary(tile: number): boolean {
    return !isWall(tile);
}

function isSquareGrid(grid: number[][]): boolean {
    const size = grid.length;
    if (size === 0) return false;
    return grid.every((line) => Array.isArray(line) && line.length === size);
}
function bfsWalkable(
    grid: number[][],
    size: number,
    start: Coord,
    blocked: Set<string>,
): boolean[][] {
    const visited = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    const queue: Coord[] = [{ ...start }];
    visited[start.col][start.row] = true;

    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) continue;

        for (const direction of DIRECTIONS) {
            const nextRow = current.row + direction.row;
            const nextCol = current.col + direction.col;
            if (!isInBounds(size, nextRow, nextCol)) continue;
            if (visited[nextCol][nextRow]) continue;
            if (blocked.has(coordKey({ row: nextRow, col: nextCol }))) continue;
            if (!isWalkableWithoutSanctuary(getTileAt(grid, nextRow, nextCol))) continue;

            visited[nextCol][nextRow] = true;
            queue.push({ row: nextRow, col: nextCol });
        }
    }

    return visited;
}

function findFirstWalkable(
    grid: number[][],
    size: number,
    blocked: Set<string>,
): Coord | null {
    for (let col = 0; col < size; col++) {
        for (let row = 0; row < size; row++) {
            if (blocked.has(coordKey({ row, col }))) continue;
            if (isWalkableWithoutSanctuary(getTileAt(grid, row, col))) return { row, col };
        }
    }

    return null;
}

function collectUnreachable(
    grid: number[][],
    size: number,
    visited: boolean[][],
    blocked: Set<string>,
): { unreachableCount: number; sample?: Coord[] } {
    let unreachableCount = 0;
    const sample: Coord[] = [];

    for (let col = 0; col < size; col++) {
        for (let row = 0; row < size; row++) {
            if (blocked.has(coordKey({ row, col }))) continue;
            if (!isWalkableWithoutSanctuary(getTileAt(grid, row, col))) continue;
            if (visited[col][row]) continue;

            unreachableCount++;
            if (sample.length < SAMPLE_LIMIT) sample.push({ row, col });
        }
    }

    return { unreachableCount, sample: sample.length > 0 ? sample : undefined };
}

export function validateTerrainCoverage(grid: number[][]): TerrainCoverageResult {
    if (!isSquareGrid(grid)) return { ok: false, coverage: 0 };
    const size = grid.length;
    const totalTileCount = size * size;
    if (totalTileCount === 0) return { ok: false, coverage: 0 };

    let terrainCount = 0;
    for (let col = 0; col < size; col++) {
        for (let row = 0; row < size; row++) {
            if (isTerrain(getTileAt(grid, row, col))) terrainCount++;
        }
    }

    const coverage = terrainCount / totalTileCount;
    return { ok: coverage >= MIN_TERRAIN_RATIO, coverage };
}

export function validateTerrainAccessibility(grid: number[][]): { ok: boolean; unreachableCount: number; sample?: Coord[] } {
    if (!isSquareGrid(grid)) return { ok: false, unreachableCount: 0 };
    const size = grid.length;
    const blocked = new Set<string>();
    const start = findFirstWalkable(grid, size, blocked);
    if (!start) return { ok: false, unreachableCount: 0 };
    const visited = bfsWalkable(grid, size, start, blocked);
    const { unreachableCount, sample } = collectUnreachable(grid, size, visited, blocked);
    return { ok: unreachableCount === 0, unreachableCount, sample };
}

@Injectable()
export class GridVerifier {
    verify(grid: number[][], objects?: Partial<GameObjects>): InvalidReason[] {
        if (!isSquareGrid(grid)) {
            return [{ code: 'grid_invalid', detail: 'grid must be a non-empty square matrix' }];
        }

        const spawnPoints = Array.isArray(objects?.spawn) ? objects.spawn : [];
        const attackSanctuaries = Array.isArray(objects?.attackSanctuaries) ? objects.attackSanctuaries : [];
        const healthSanctuaries = Array.isArray(objects?.healthSanctuaries) ? objects.healthSanctuaries : [];
        const flags = Array.isArray(objects?.flag) ? objects.flag : [];
        const size = grid.length;

        const sanctuaryFootprint = this.buildSanctuaryFootprint([...attackSanctuaries, ...healthSanctuaries], size);

        return [
            ...this.verifyTerrainCoverage(grid),
            ...this.verifySpawns(grid, spawnPoints),
            ...this.verifyDoors(grid),
            ...this.verifySanctuaryAnchors(grid, attackSanctuaries, healthSanctuaries, spawnPoints, flags),
            ...this.verifyAccessibility(grid, spawnPoints, sanctuaryFootprint),
            ...this.verifySanctuaryReachability(grid, sanctuaryFootprint, [...attackSanctuaries, ...healthSanctuaries], spawnPoints),
        ];
    }

    private verifyTerrainCoverage(grid: number[][]): InvalidReason[] {
        const result = validateTerrainCoverage(grid);
        if (!result.ok) {
            return [{ code: 'grid_terrain_coverage', detail: `terrain=${Math.round(result.coverage * PERCENT_SCALE)}% (<50%)` }];
        }

        return [];
    }

    private verifySpawns(grid: number[][], spawnPoints: Coord[]): InvalidReason[] {
        const size = grid.length;
        const { min, max } = getSpawnLimitsByGridSize(size);
        const reasons: InvalidReason[] = [];

        if (spawnPoints.length < min || spawnPoints.length > max) {
            reasons.push({ code: 'spawn_count', detail: `got=${spawnPoints.length}, expected=[${min}..${max}]` });
        }

        const seen = new Set<string>();
        for (const spawn of spawnPoints) {
            if (!isInBounds(size, spawn.row, spawn.col)) {
                reasons.push({ code: 'spawn_out_of_bounds', detail: `row=${spawn.row}, col=${spawn.col}` });
                continue;
            }

            const key = coordKey(spawn);
            if (seen.has(key)) {
                reasons.push({ code: 'spawn_out_of_bounds', detail: `duplicate=${key}` });
                continue;
            }
            seen.add(key);

            const tile = getTileAt(grid, spawn.row, spawn.col);
            if (!isTerrain(tile)) {
                reasons.push({ code: 'spawn_on_wall', detail: `${spawn.row},${spawn.col}` });
            }
        }

        return reasons;
    }

    private verifyDoors(grid: number[][]): InvalidReason[] {
        const size = grid.length;
        const reasons: InvalidReason[] = [];

        for (let col = 0; col < size; col++) {
            for (let row = 0; row < size; row++) {
                const tile = getTileAt(grid, row, col);
                if (!isDoor(tile)) continue;

                const isEdge = row === 0 || col === 0 || row === size - 1 || col === size - 1;
                if (isEdge) {
                    reasons.push({ code: 'door_invalid', detail: `edge door at (${row},${col})` });
                    continue;
                }

                if (!this.isDoorTopologyValid(grid, row, col)) {
                    reasons.push({ code: 'door_invalid', detail: `invalid topology at (${row},${col})` });
                }
            }
        }

        return reasons;
    }

    private isDoorTopologyValid(grid: number[][], row: number, col: number): boolean {
        const top = getTileAt(grid, row, col - 1);
        const bottom = getTileAt(grid, row, col + 1);
        const left = getTileAt(grid, row - 1, col);
        const right = getTileAt(grid, row + 1, col);

        const verticalConfiguration = isWall(top) && isWall(bottom) && isTerrain(left) && isTerrain(right);
        const horizontalConfiguration = isWall(left) && isWall(right) && isTerrain(top) && isTerrain(bottom);
        return verticalConfiguration || horizontalConfiguration;
    }

    private verifySanctuaryAnchors(
        grid: number[][],
        attackSanctuaries: Coord[],
        healthSanctuaries: Coord[],
        spawnPoints: Coord[],
        flags: Coord[],
    ): InvalidReason[] {
        const size = grid.length;
        const reasons: InvalidReason[] = [];
        const maxSanctuaries = getSanctuaryLimitByGridSize(size);
        if (attackSanctuaries.length > maxSanctuaries) {
            reasons.push({ code: 'sanctuary_count', detail: `attack got=${attackSanctuaries.length}, max=${maxSanctuaries}` });
        }
        if (healthSanctuaries.length > maxSanctuaries) {
            reasons.push({ code: 'sanctuary_count', detail: `health got=${healthSanctuaries.length}, max=${maxSanctuaries}` });
        }

        const occupiedBySingleTileObjects = new Set<string>([
            ...spawnPoints.map((spawn) => coordKey(spawn)),
            ...flags.map((flag) => coordKey(flag)),
        ]);
        const occupiedBySanctuaries = new Set<string>();

        for (const sanctuary of [...attackSanctuaries, ...healthSanctuaries]) {
            const footprint = this.getSanctuaryFootprint(sanctuary);
            if (footprint.some((tile) => !isInBounds(size, tile.row, tile.col))) {
                reasons.push({ code: 'sanctuary_out_of_bounds', detail: `anchor=(${sanctuary.row},${sanctuary.col})` });
                continue;
            }

            const invalidTerrain = footprint.some((tile) => !isTerrain(getTileAt(grid, tile.row, tile.col)));
            if (invalidTerrain) {
                reasons.push({ code: 'sanctuary_on_invalid_tile', detail: `anchor=(${sanctuary.row},${sanctuary.col})` });
                continue;
            }

            const overlapsSingleObject = footprint.some((tile) => occupiedBySingleTileObjects.has(coordKey(tile)));
            if (overlapsSingleObject) {
                reasons.push({ code: 'sanctuary_overlap', detail: `anchor=(${sanctuary.row},${sanctuary.col})` });
                continue;
            }

            const overlapsSanctuary = footprint.some((tile) => occupiedBySanctuaries.has(coordKey(tile)));
            if (overlapsSanctuary) {
                reasons.push({ code: 'sanctuary_overlap', detail: `anchor=(${sanctuary.row},${sanctuary.col})` });
                continue;
            }

            for (const tile of footprint) {
                occupiedBySanctuaries.add(coordKey(tile));
            }
        }

        return reasons;
    }

    private verifyAccessibility(grid: number[][], spawnPoints: Coord[], sanctuaryFootprint: Set<string>): InvalidReason[] {
        const size = grid.length;
        const firstSpawn = spawnPoints.find((spawn) =>
            isInBounds(size, spawn.row, spawn.col)
            && isWalkableWithoutSanctuary(getTileAt(grid, spawn.row, spawn.col))
            && !sanctuaryFootprint.has(coordKey(spawn)),
        );
        const start = firstSpawn ?? findFirstWalkable(grid, size, sanctuaryFootprint);
        if (!start) return [{ code: 'grid_not_accessible', detail: 'no walkable tile available' }];

        const visited = bfsWalkable(grid, size, start, sanctuaryFootprint);
        const { unreachableCount } = collectUnreachable(grid, size, visited, sanctuaryFootprint);
        if (unreachableCount > 0) {
            return [{ code: 'grid_not_accessible', detail: `unreachable_walkable=${unreachableCount}` }];
        }

        return [];
    }

    private verifySanctuaryReachability(
        grid: number[][],
        sanctuaryFootprint: Set<string>,
        sanctuaries: Coord[],
        spawnPoints: Coord[],
    ): InvalidReason[] {
        if (sanctuaries.length === 0) return [];

        const size = grid.length;
        const firstSpawn = spawnPoints.find((spawn) =>
            isInBounds(size, spawn.row, spawn.col)
            && isWalkableWithoutSanctuary(getTileAt(grid, spawn.row, spawn.col))
            && !sanctuaryFootprint.has(coordKey(spawn)),
        );
        const start = firstSpawn ?? findFirstWalkable(grid, size, sanctuaryFootprint);
        if (!start) return [];

        const visited = bfsWalkable(grid, size, start, sanctuaryFootprint);
        const reasons: InvalidReason[] = [];

        for (const sanctuary of sanctuaries) {
            const footprint = this.getSanctuaryFootprint(sanctuary);
            const hasAccessibleAdjacentTile = footprint.some((tile) =>
                DIRECTIONS.some((direction) => {
                    const adjacent = { row: tile.row + direction.row, col: tile.col + direction.col };
                    if (!isInBounds(size, adjacent.row, adjacent.col)) return false;
                    if (footprint.some((footprintTile) => footprintTile.row === adjacent.row && footprintTile.col === adjacent.col)) {
                        return false;
                    }
                    if (sanctuaryFootprint.has(coordKey(adjacent))) return false;
                    if (!isWalkableWithoutSanctuary(getTileAt(grid, adjacent.row, adjacent.col))) return false;
                    return visited[adjacent.col][adjacent.row];
                }),
            );

            if (!hasAccessibleAdjacentTile) {
                reasons.push({ code: 'sanctuary_not_accessible', detail: `anchor=(${sanctuary.row},${sanctuary.col})` });
            }
        }

        return reasons;
    }

    private buildSanctuaryFootprint(sanctuaries: Coord[], size: number): Set<string> {
        const blocked = new Set<string>();
        for (const sanctuary of sanctuaries) {
            for (const tile of this.getSanctuaryFootprint(sanctuary)) {
                if (isInBounds(size, tile.row, tile.col)) {
                    blocked.add(coordKey(tile));
                }
            }
        }
        return blocked;
    }

    private getSanctuaryFootprint(anchor: Coord): Coord[] {
        return [
            { row: anchor.row, col: anchor.col },
            { row: anchor.row + 1, col: anchor.col },
            { row: anchor.row, col: anchor.col + 1 },
            { row: anchor.row + 1, col: anchor.col + 1 },
        ];
    }
}
