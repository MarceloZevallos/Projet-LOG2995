import { Injectable } from '@angular/core';
import { GameGrid, GameState, TileType } from '@app/interfaces/game-state';
import { getSpawnLimitsByGridSize } from '@app/services/spawn-limits';
import { BehaviorSubject } from 'rxjs';


@Injectable({
    providedIn: 'root',
})
export class GameGridService {
    private readonly gameStateSubject = new BehaviorSubject<GameState | null>(null);
    gameState$ = this.gameStateSubject.asObservable();

    initializeGrid(size: number): void {
        const grid: GameGrid = {
            size,
            cells: new Array(size)
                .fill(null)
                .map(() => new Array(size).fill(null).map(() => ({ type: 'terrain' as TileType }))),
        };
        const limits = getSpawnLimitsByGridSize(size);
        const state: GameState = { grid, selectedTool: 'terrain', spawnCount: 0, maxSpawns: limits.max };
        this.gameStateSubject.next(state);
    }

    getGameState(): GameState | null {
        return this.gameStateSubject.value;
    }

    placeTile(x: number, y: number, tileType: TileType): void {
        const state = this.gameStateSubject.value;
        if (!state || x < 0 || y < 0 || x >= state.grid.size || y >= state.grid.size) return;
        const tile = state.grid.cells[y][x];
        if (tile.type === tileType) return;
        tile.type = tileType;
        if (tileType === 'wall' && tile.object === 'spawn') {
            tile.object = undefined;
            state.spawnCount--;
        }
        this.gameStateSubject.next({ ...state });
    }

    removeTile(x: number, y: number): void {
        const state = this.gameStateSubject.value;
        if (!state) return;
        state.grid.cells[y][x].type = 'terrain';
        this.gameStateSubject.next({ ...state });
    }

    placeObject(x: number, y: number): boolean {
        const state = this.gameStateSubject.value;
        if (!state) return false;
        const tile = state.grid.cells[y][x];
        if (tile.type !== 'terrain' || tile.object || state.spawnCount >= state.maxSpawns) return false;
        tile.object = 'spawn';
        state.spawnCount++;
        this.gameStateSubject.next({ ...state });
        return true;
    }

    removeObject(x: number, y: number): void {
        const state = this.gameStateSubject.value;
        if (!state) return;
        const tile = state.grid.cells[y][x];
        if (tile.object === 'spawn') {
            tile.object = undefined;
            state.spawnCount--;
            this.gameStateSubject.next({ ...state });
        }
    }

    setSelectedTool(tool: 'terrain' | 'wall' | 'spawn'): void {
        const state = this.gameStateSubject.value;
        if (state) {
            state.selectedTool = tool;
            this.gameStateSubject.next({ ...state });
        }
    }

    resetGrid(): void {
        const state = this.gameStateSubject.value;
        if (state) this.initializeGrid(state.grid.size);
    }

    loadState(state: GameState): void {
        const clonedGrid = state.grid.cells.map((row: GameGrid['cells'][number]) =>
            row.map((cell: GameGrid['cells'][number][number]) => ({ ...cell })),
        );
        this.gameStateSubject.next({ ...state, grid: { ...state.grid, cells: clonedGrid } });
    }
}
