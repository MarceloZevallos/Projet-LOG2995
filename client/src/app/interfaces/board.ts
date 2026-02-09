import { Grid } from '@app/classes/grid';

export interface Board {
    name: string;
    description: string;
    size: string;
    mode: string;
    grid: Grid;
}