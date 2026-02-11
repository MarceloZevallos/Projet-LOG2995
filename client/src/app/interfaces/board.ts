import { Grid, SizeKey } from '@app/classes/grid';

export interface Board {
    name: string;
    description: string;
    size: SizeKey;
    mode: string;
    grid: Grid;
}