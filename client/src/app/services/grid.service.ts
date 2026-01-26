import { Injectable } from '@angular/core';
import { Grid } from '@app/classes/grid';

@Injectable({
    providedIn: 'root',
})
export class GridService {
    mode: string;
    size: string;

    createGrid(): Grid {
        return new Grid(this.size);
    }

    setConfig(mode: string, size: string) {
        this.mode = mode;
        this.size = size;
    };
}
