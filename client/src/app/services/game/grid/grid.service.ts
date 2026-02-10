import { Injectable } from '@angular/core';
import { Grid, SizeKey } from '@app/classes/grid';

@Injectable({
    providedIn: 'root',
})
export class GridService {
    mode: string = 'classic';
    size: SizeKey = 'Small';

    createGrid(): Grid {
        return new Grid(this.size);
    }

    setConfig(mode: string, size: SizeKey): void {
        this.mode = mode;
        this.size = size;
    }
}
