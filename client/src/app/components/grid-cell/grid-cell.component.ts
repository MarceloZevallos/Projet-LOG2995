import { Component, Input } from '@angular/core';
import { Cell } from '@app/classes/cell';

@Component({
  selector: 'app-grid-cell',
  imports: [],
  templateUrl: './grid-cell.component.html',
  styleUrl: './grid-cell.component.scss',
})
export class GridCellComponent {
  @Input({ required: true }) cell!: Cell;
}
