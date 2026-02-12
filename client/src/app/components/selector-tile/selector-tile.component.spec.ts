import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectorTile } from '@app/classes/selector-tile';
import { SelectorTileComponent } from './selector-tile.component';

describe('SelectorTileComponent', () => {
  let component: SelectorTileComponent;
  let fixture: ComponentFixture<SelectorTileComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectorTileComponent],
    })
      .compileComponents();

    fixture = TestBed.createComponent(SelectorTileComponent);
    component = fixture.componentInstance;
    component.item = new SelectorTile('/path', 'texture', 'display', 'desc');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should emit itemClicked on click ', () => {
    const emitSpy = spyOn(component.itemClicked, 'emit');
    component.onClick();
    expect(emitSpy).toHaveBeenCalledWith(component.item);
  });
});
