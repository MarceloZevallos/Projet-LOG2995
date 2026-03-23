import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { GridCellComponent } from '@app/components/grid-cell/grid-cell.component';
import { TILE_DEFINITIONS } from '@app/constants/editor-palette.constants';
import { PartyPlayer } from '@common/party';

@Component({
  selector: 'app-editor-grid',
  imports: [GridCellComponent],
  templateUrl: './editor-grid.component.html',
  styleUrl: './editor-grid.component.scss',
})
export class EditorGridComponent {
  @Input({ required: true }) grid: Grid;

  @Output() cellClicked = new EventEmitter<{ cell: Cell, event: MouseEvent }>();
  @Output() cellRightClicked = new EventEmitter<{ cell: Cell, event: MouseEvent }>();
  @Output() cellUnclicked = new EventEmitter<null>();
  @Output() cellMouseEnter = new EventEmitter<Cell>();
  @Output() gridMouseEnter = new EventEmitter<null>();
  @Output() gridMouseLeave = new EventEmitter<null>();

  @ViewChild('tooltipEl', { static: true }) private tooltipEl!: ElementRef<HTMLDivElement>;

  private readonly tooltipOffset = 12;

  onCellClick(cell: Cell, event: MouseEvent): void {
    this.cellClicked.emit({ cell, event });
  }

  onCellRightClick(cell: Cell, event: MouseEvent): void {
    event.preventDefault();
    this.cellRightClicked.emit({ cell, event });
  }

  showTooltip(cell: Cell, mouseEvent: MouseEvent, playerOnCell?: PartyPlayer): void {
    const tileName = TILE_DEFINITIONS.find((t) => t.texture === cell.texture)?.textureDisplay ?? cell.texture;
    const lines: string[] = [
      `Position: (${cell.position.x}, ${cell.position.y})`,
      `Type: ${tileName}`,
      `Cout: ${cell.getMovementCost()}`,
    ];
    if (cell.object) lines.push(`Objet: ${cell.object.texture}`);
    if (playerOnCell) {
      lines.push(`Joueur: ${playerOnCell.attributes.name}`);
      lines.push(`PV: ${playerOnCell.state.health}`);
    }
    const el = this.tooltipEl.nativeElement;
    el.innerText = lines.join('\n');
    el.style.left = `${mouseEvent.clientX + this.tooltipOffset}px`;
    el.style.top = `${mouseEvent.clientY + this.tooltipOffset}px`;
    el.style.display = 'block';
  }

  hideTooltip(): void {
    this.tooltipEl.nativeElement.style.display = 'none';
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
