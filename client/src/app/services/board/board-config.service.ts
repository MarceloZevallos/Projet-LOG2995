import { Injectable } from '@angular/core';
import { Grid, SizeKey } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { GridConfig } from '@app/interfaces/grid-config';

@Injectable({
    providedIn: 'root',
})
export class BoardConfigService {
    private readonly config: GridConfig = {
        mode: GameMode.Classic,
        size: Size.Small,
    };

    getConfig(): GridConfig {
        return { ...this.config };
    }

    setConfig(mode: GridConfig['mode'], size: SizeKey): void {
        this.config.mode = mode;
        this.config.size = size;
        sessionStorage.setItem('mode', mode);
        sessionStorage.setItem('size', size);
    }

    createBoard(): Board {
        const board: Board = {
            name: '',
            description: '',
            size: this.config.size,
            mode: this.config.mode,
            grid: new Grid(this.config.size),
        };
        return board;
    }
}
