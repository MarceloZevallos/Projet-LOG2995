import { Injectable } from "@angular/core";
import { Grid } from "@app/classes/grid";

@Injectable({
    providedIn: 'root',
})
export class GridService {
    createGrid(size: string): Grid {
        return new Grid(size);
    }
}
