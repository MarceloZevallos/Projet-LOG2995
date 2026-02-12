import { TestBed } from '@angular/core/testing';
import { MouseButton } from '@app/constants/consts';
import { MouseService } from '@app/services/mouse.service';

describe('MouseService', () => {
    let service: MouseService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(MouseService);
    });

    it('isLeftClick should return true for left click', () => {
        const event = { button: MouseButton.Left } as MouseEvent;
        expect(service.isLeftClick(event)).toBeTrue();
    });

    it('isLeftClick should return false for non-left click', () => {
        const event = { button: MouseButton.Right } as MouseEvent;
        expect(service.isLeftClick(event)).toBeFalse();
    });
});
