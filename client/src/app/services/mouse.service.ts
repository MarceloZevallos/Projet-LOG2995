import { Injectable } from '@angular/core';
import { MouseButton } from '@app/constants/consts';

@Injectable({
    providedIn: 'root',
})
export class MouseService {
    isLeftClick(event: MouseEvent): boolean {
        return event.button === MouseButton.Left;
    }
}
