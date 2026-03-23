import { Grid, SizeKey } from '@app/classes/grid';
import { GameMode } from '@app/constants/board.constants';

export interface Board {
    name: string;
    description: string;
    size: SizeKey;
    mode: GameMode;
    grid: Grid;
}
