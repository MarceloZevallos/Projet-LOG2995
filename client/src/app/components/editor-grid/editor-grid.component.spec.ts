import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Grid } from '@app/classes/grid';
import { Size } from '@app/constants/board.constants';
import { EditorGridComponent } from './editor-grid.component';

describe('EditorGridComponent', () => {
  let component: EditorGridComponent;
  let fixture: ComponentFixture<EditorGridComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditorGridComponent],
    })
      .compileComponents();

    fixture = TestBed.createComponent(EditorGridComponent);
    component = fixture.componentInstance;
    component.grid = new Grid(Size.Small);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should emit cellClicked', () => {
    const cell = component.grid.cells[0][0];
    const event = new MouseEvent('click');
    const emitSpy = spyOn(component.cellClicked, 'emit');
    component.onCellClick(cell, event);
    expect(emitSpy).toHaveBeenCalledWith({ cell, event });
  });

  it('should emit cellUnclicked', () => {
    const emitSpy = spyOn(component.cellUnclicked, 'emit');
    component.onCellUnclick();
    expect(emitSpy).toHaveBeenCalled();
  });

  it('should emit cellMouseEnter ', () => {
    const cell = component.grid.cells[1][1];
    const emitSpy = spyOn(component.cellMouseEnter, 'emit');
    component.onCellMouseEnter(cell);
    expect(emitSpy).toHaveBeenCalledWith(cell);
  });

  it('should emit gridMouseEnter and  gridMouseLeave', () => {
    const enterSpy = spyOn(component.gridMouseEnter, 'emit');
    const leaveSpy = spyOn(component.gridMouseLeave, 'emit');
    component.onGridMouseEnter();
    component.onGridMouseLeave();
    expect(enterSpy).toHaveBeenCalled();
    expect(leaveSpy).toHaveBeenCalled();
  });
});
