import { NgClass } from '@angular/common';
import { Component, Input } from '@angular/core';
import { Cell } from '@app/classes/cell';

@Component({
  selector: 'app-grid-cell',
  imports: [NgClass],
  templateUrl: './grid-cell.component.html',
  styleUrl: './grid-cell.component.scss',
})
export class GridCellComponent {
  @Input({ required: true }) cell: Cell;
  @Input() interactive = true;
  @Input() sanctDisabled = false;
  @Input() actionHighlighted = false;
}
