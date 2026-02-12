import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { GridCellComponent } from '@app/components/grid-cell/grid-cell.component';

@Component({
  selector: 'app-editor-grid',
  imports: [GridCellComponent],
  templateUrl: './editor-grid.component.html',
  styleUrl: './editor-grid.component.scss',
})
export class EditorGridComponent {
  @Input({ required: true }) grid: Grid;

  @Output() cellClicked = new EventEmitter<{ cell: Cell, event: MouseEvent }>();
  @Output() cellUnclicked = new EventEmitter<null>();
  @Output() cellMouseEnter = new EventEmitter<Cell>();
  @Output() gridMouseEnter = new EventEmitter<null>();
  @Output() gridMouseLeave = new EventEmitter<null>();

  onCellClick(cell: Cell, event: MouseEvent): void {
    this.cellClicked.emit({ cell, event });
  }

  onCellUnclick(): void {
    this.cellUnclicked.emit();
  }

  onCellMouseEnter(cell: Cell): void {
    this.cellMouseEnter.emit(cell);
  }

  onGridMouseEnter(): void {
    this.gridMouseEnter.emit();
  }

  onGridMouseLeave(): void {
    this.gridMouseLeave.emit();
  }
}
