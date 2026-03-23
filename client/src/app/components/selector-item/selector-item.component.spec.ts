import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { Size } from '@app/constants/board.constants';
import { SelectorItemComponent } from './selector-item.component';

describe('SelectorItemComponent', () => {
    let component: SelectorItemComponent;
    let fixture: ComponentFixture<SelectorItemComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SelectorItemComponent],
        })
            .compileComponents();

        fixture = TestBed.createComponent(SelectorItemComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        component.item = new SelectorTile('/path', 'texture', 'display', 'desc');
        fixture.detectChanges();
        expect(component).toBeTruthy();
    });

    it('should emit itemClicked on click', () => {
        component.item = new SelectorTile('/path', 'texture', 'display', 'desc');
        const emitSpy = spyOn(component.itemClicked, 'emit');
        component.onClick();
        expect(emitSpy).toHaveBeenCalledWith(component.item);
    });

    it(' should calculate remaining count for objects', () => {
        const obj = new SelectorObject('/path', 'spawn', 'Spawn', 'desc', Size.Small);
        obj.placedAmount = 1;
        component.item = obj;
        expect(component.remainingCount).toBe(obj.maxAmount - 1);
        expect(component.showCount).toBeTrue();
    });
});
