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
  @Input({ required: true }) grid!: Grid;
  @Output() cellClicked = new EventEmitter<{ cell: Cell, event: MouseEvent }>();

  onCellClick(cell: Cell, event: MouseEvent) {
    this.cellClicked.emit({ cell, event });
  }
}
