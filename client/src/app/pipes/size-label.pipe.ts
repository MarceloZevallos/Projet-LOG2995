import { Pipe, PipeTransform } from '@angular/core';
import { GAME_SIZES } from '@app/interfaces/game-config';

@Pipe({
    name: 'sizeLabel',
    standalone: true,
})
export class SizeLabelPipe implements PipeTransform {
    transform(size: number): string {
        const sizeConfig = Object.values(GAME_SIZES).find((config) => config.gridSize === size);
        return sizeConfig?.name ?? 'Inconnue';
    }
}
