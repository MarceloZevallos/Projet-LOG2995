import { Component, ElementRef, EventEmitter, inject, Input, Output, ViewChild } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { GridCellComponent } from '@app/components/grid-cell/grid-cell.component';
import { OBJECT_DEFINITIONS, TILE_DEFINITIONS } from '@app/constants/editor-palette.constants';
import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GridCoord } from '@common/game';
import { PartyPlayer } from '@common/party';

type GridInteractionMode = 'editor' | 'readonly';


@Component({
  selector: 'app-editor-grid',
  imports: [GridCellComponent],
  templateUrl: './editor-grid.component.html',
  styleUrl: './editor-grid.component.scss',
})
export class EditorGridComponent {
  @Input({ required: true }) grid: Grid;
  @Input() interactionMode: GridInteractionMode = 'editor';
  @Input() inactiveSanctuaries: GridCoord[] = [];
  @Input() actionHighlightCoords: GridCoord[] = [];

  @Output() cellClicked = new EventEmitter<{ cell: Cell, event: MouseEvent }>();
  @Output() cellRightClicked = new EventEmitter<{ cell: Cell, event: MouseEvent }>();
  @Output() cellUnclicked = new EventEmitter<null>();
  @Output() cellMouseEnter = new EventEmitter<Cell>();
  @Output() gridMouseEnter = new EventEmitter<null>();
  @Output() gridMouseLeave = new EventEmitter<null>();

  @ViewChild('tooltipEl', { static: true }) private tooltipEl!: ElementRef<HTMLDivElement>;
  @ViewChild('gridEl', { static: true }) private gridEl!: ElementRef<HTMLDivElement>;

  private readonly sanctuaryService = inject(SanctuaryService);

  private readonly tooltipOffset = 12;

  onCellClick(cell: Cell, event: MouseEvent): void {
    if (this.interactionMode !== 'editor') return;
    this.cellClicked.emit({ cell, event });
  }

  shouldSanctuaryBeUsable(cell: Cell): boolean {
    const isSanctuaryPosition = this.sanctuaryService.isUnderSanctuary(cell, this.grid);
    if (!isSanctuaryPosition) return true;
    const sanctuaryPos = this.sanctuaryService.getSanctuaryPos(cell, this.grid);
    if (!sanctuaryPos) return true;
    return this.sanctuaryService.isSanctuaryActive(sanctuaryPos, this.inactiveSanctuaries);
  }

  isSanctuaryInactive(cell: Cell): boolean {
    if (!cell.hasSanctuary()) return false;
    const sanctuaryPos = this.sanctuaryService.getSanctuaryPos(cell, this.grid);
    if (!sanctuaryPos) return false;
    return !this.sanctuaryService.isSanctuaryActive(sanctuaryPos, this.inactiveSanctuaries);
  }

  onCellActivate(cell: Cell, event: MouseEvent): void {
    if (this.interactionMode !== 'readonly') return;
    this.cellClicked.emit({ cell, event });
  }

  onCellRightClick(cell: Cell, event: MouseEvent): void {
    event.preventDefault();
    const resolvedCell = this.resolveCellFromEvent(event) ?? cell;
    this.cellRightClicked.emit({ cell: resolvedCell, event });
  }

  showTooltip(cell: Cell, mouseEvent: MouseEvent, playerOnCell?: PartyPlayer): void {
    const el = this.tooltipEl.nativeElement;
    const lines = this.getCellInfoLines(cell);
    let html = this.escapeHtml(lines.join('\n'));

    if (playerOnCell) {
      html += this.getPlayerAvatar(playerOnCell);
    }

    el.innerHTML = html;
    el.style.display = 'block';

    const rect = el.getBoundingClientRect();
    let top = mouseEvent.clientY + this.tooltipOffset;
    let left = mouseEvent.clientX + this.tooltipOffset;
    if (top + rect.height > window.innerHeight) {
      top = mouseEvent.clientY - rect.height - this.tooltipOffset;
    }
    if (left + rect.width > window.innerWidth) {
      left = mouseEvent.clientX - rect.width - this.tooltipOffset;
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  hideTooltip(): void {
    const tooltipElement = this.tooltipEl.nativeElement;
    tooltipElement.style.display = 'none';
  }

  onCellUnclick(): void {
    if (this.interactionMode !== 'editor') return;
    this.cellUnclicked.emit();
  }

  onCellMouseEnter(cell: Cell): void {
    if (this.interactionMode !== 'editor') return;
    this.cellMouseEnter.emit(cell);
  }

  onGridMouseEnter(): void {
    this.gridMouseEnter.emit();
  }

  onGridMouseLeave(): void {
    this.gridMouseLeave.emit();
  }

  isActionHighlighted(cell: Cell): boolean {
    return this.actionHighlightCoords.some((coord) => coord.row === cell.x && coord.col === cell.y);
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll('\'', '&#39;');
  }

  private resolveCellFromEvent(event: MouseEvent): Cell | null {
    const gridEl = this.gridEl?.nativeElement;
    if (!gridEl || !this.grid?.cells.length) return null;

    const rect = gridEl.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;

    const rowCount = this.grid.cells.length;
    const colCount = this.grid.cells[0]?.length ?? rowCount;
    const cellWidth = rect.width / colCount;
    const cellHeight = rect.height / rowCount;
    const colIndex = Math.min(colCount - 1, Math.floor(x / cellWidth));
    const rowIndex = Math.min(rowCount - 1, Math.floor(y / cellHeight));

    return this.grid.cells[rowIndex]?.[colIndex] ?? null;
  }

  private getCellInfoLines(cell: Cell): string[] {
    const tileName = TILE_DEFINITIONS.find((t) => t.texture === cell.texture)?.textureDisplay ?? cell.texture;
    const lines: string[] = [
      `Position: (${cell.position.x}, ${cell.position.y})`,
      `Type: ${tileName}`,
      `Cout: ${cell.getMovementCost()}`,
    ];

    const cellObject = this.getCellObject(cell);
    const objectDefinition = cellObject
      ? OBJECT_DEFINITIONS.find((definition) => definition.texture === cellObject.texture)
      : null;
    if (cellObject) {
      const objectName = objectDefinition?.textureDisplay ?? cellObject.textureDisplay ?? cellObject.texture;
      lines.push(`Objet: ${objectName}`);
      if (objectDefinition?.description || cellObject.description) {
        lines.push(`Description: ${objectDefinition?.description ?? cellObject.description}`);
      }
    }
    return lines;
  }

  private getCellObject(cell: Cell): Cell['object'] {
    if (cell.object) return cell.object;
    const sanctuaryPos = this.sanctuaryService.getSanctuaryPos(cell, this.grid);
    if (sanctuaryPos) {
      return this.grid.cells[sanctuaryPos.col]?.[sanctuaryPos.row]?.object ?? null;
    }
    return null;
  }

  private getPlayerAvatar(player: PartyPlayer): string {
    const avatarPath = this.escapeHtml(player.attributes.avatar);
    const playerName = this.escapeHtml(player.attributes.name);
    let html = `<div>Joueur: ${playerName}</div>`;
    html += `<div>PV: ${player.state.health}</div>`;
    html += `<div><img src="${avatarPath}" style="width: 5.5rem; height: 5.5rem;" alt="${playerName}"/></div>`;
    return html;
  }
}
