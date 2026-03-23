import { SizeKey } from '@app/classes/grid';
import { GameMode } from '@app/constants/board.constants';

export interface GridConfig {
    mode: GameMode;
    size: SizeKey;
}
