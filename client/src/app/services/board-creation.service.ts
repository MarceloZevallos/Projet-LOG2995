import { Injectable } from '@angular/core';
import { GAME_SIZES, GameConfig } from '@app/interfaces/game-config';
import { GameState } from '@app/interfaces/game-state';
import { getSpawnLimitsByGridSize } from '@app/services/spawn-limits';
import { Game } from '@common/game';
import { getSpawnLimitsByGridSize } from '@app/services/spawn-limits';


@Injectable({ providedIn: 'root' })
export class BoardCreationService {
    private newGameConfig: GameConfig | null = null;
    private existingGameState: GameState | null = null;
    private createdGame: Game | null = null;

    setNewGameConfig(config: GameConfig): void {
        this.newGameConfig = config;
        this.existingGameState = null;
    }

    setExistingGameState(state: GameState): void {
        this.existingGameState = state;
        this.newGameConfig = null;
    }

    consumeNewGameConfig(): GameConfig | null {
        const config = this.newGameConfig;
        this.newGameConfig = null;
        return config;
    }

    consumeExistingGameState(): GameState | null {
        const state = this.existingGameState;
        this.existingGameState = null;
        return state;
    }

    createSampleExistingState(): GameState {
        const size = GAME_SIZES.medium.gridSize;
        const cells = new Array(size)
            .fill(null)
            .map(() => new Array(size).fill(null).map(() => ({ type: 'terrain' as const, object: undefined })));
        const limits = getSpawnLimitsByGridSize(size);

        const limits = getSpawnLimitsByGridSize(size);

        return {
            grid: { size, cells },
            selectedTool: 'terrain',
            spawnCount: 0,
            maxSpawns: limits.max,
        };

    }

    setCreatedGame(game: Game | null): void {
        this.createdGame = game;
    }

    getCreatedGame(): Game | null {
        return this.createdGame;
    }
}
