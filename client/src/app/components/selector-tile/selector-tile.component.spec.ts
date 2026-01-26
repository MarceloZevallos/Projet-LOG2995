import { ComponentFixture, TestBed } from '@angular/core/testing';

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
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
