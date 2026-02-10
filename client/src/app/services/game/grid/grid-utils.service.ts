import { Injectable } from '@angular/core';
import { Game } from '@common/game';

@Injectable({
    providedIn: 'root',
})
export class GridUtilsService {
    createGrid(game: Game): number[] {
        const size = game.size;
        const gridArray = [] as number[];
        for (let i = 0; i < size * size; i++) {
            gridArray.push(i);
        }
        return gridArray;
    }
}
