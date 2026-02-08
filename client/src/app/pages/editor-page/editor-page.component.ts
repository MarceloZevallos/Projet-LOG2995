import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, inject, OnInit } from '@angular/core';
import { FormControl, FormGroup, FormsModule, Validators } from '@angular/forms';
import { Cell } from '@app/classes/cell';
import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { EditorSelectorComponent } from '@app/components/editor-selector/editor-selector.component';
import { SelectorItem } from '@app/interfaces/selector-item';
import { Board } from '@app/interfaces/board';
import { BoardService } from '@app/services/board.service';
import { GameService } from '@app/services/game/game.service';
import { SelectorService } from '@app/services/selector.service';

const MAX_LENGTH_NAME = 50;
const MAX_LENGTH_DESCRIPTION = 500;

type InvalidReason = { code: string; detail?: string };
type GameInvalidResponse = { message: string; reasons?: InvalidReason[] };

@Component({
  selector: 'app-editor-page',
  imports: [EditorGridComponent, EditorSelectorComponent, FormsModule],
  templateUrl: './editor-page.component.html',
  styleUrl: './editor-page.component.scss',
})

export class EditorPageComponent implements OnInit {
  private readonly selectorService = inject(SelectorService);
  private readonly gameService = inject(GameService);
  private readonly boardService = inject(BoardService);

  board: Board = this.boardService.createBoard();

  isSaving = false;
  isLeftMouseDown: boolean;
  isRightMouseDown: boolean;
  isShiftDown: boolean;
  lastCellHovered: Cell;

  metaForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_LENGTH_NAME)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_LENGTH_DESCRIPTION)] }),
  });

  ngOnInit() {
    Cell.nextId = 0;
    this.selectorService.initItems(this.board.grid.size);
    this.isSaving = false;
  }

  get tiles(): SelectorTile[] {
    return this.selectorService.tiles;
  }

  get objects(): SelectorObject[] {
    return this.selectorService.objects;
  }

  @HostListener('mouseup')
  onMouseUp() {
    this.isLeftMouseDown = false;
    this.isRightMouseDown = false;
  }

  @HostListener('window:keydown', ['$event'])
  onShiftDown(event: KeyboardEvent) {
    if (event.key === 'Shift') {
      this.isShiftDown = true;
    }
  }

  @HostListener('window:keyup', ['$event'])
  handleKeyUp(event: KeyboardEvent) {
    if (event.key === 'Shift') {
      this.isShiftDown = false;
    }
  }

  onItemClick(item: SelectorItem) {
    this.selectorService.deactivateItems();
    item.isActive = true;
  }

  onCellClick(data: { cell: Cell, event: MouseEvent }) {
    const { cell, event } = data;
    event.preventDefault();
    const button = event.button;
    this.lastCellHovered = cell;

    const activeItem = this.selectorService.getActiveItem();
    if (button === 0) {
      this.isLeftMouseDown = true;
      if (activeItem)
        activeItem.apply(cell);
    } else if (button === 2) {
      this.isRightMouseDown = true;
      if (!this.isShiftDown)
        cell.resetTile();
      else {
        cell.resetObject();
      }
    }
  }

  onCellMouseEnter(cell: Cell): void {
    if (this.isLeftMouseDown || this.isRightMouseDown) {
      const activeItem = this.selectorService.getActiveItem();
      const hoveredCells = this.boardService.getCellLine(this.board.grid, this.lastCellHovered, cell);
      if (this.isLeftMouseDown) {
        if (activeItem) {
          if (this.selectorService.isTile(activeItem))
            for (const c of hoveredCells)
              activeItem?.apply(c);
        }
      } else if (this.isRightMouseDown) {
        if (!this.isShiftDown) {
          for (const c of hoveredCells)
            c.resetTile();
        } else {
          for (const c of hoveredCells)
            c.resetObject();
        }
      }
    }
    this.lastCellHovered = cell;
  }

  resetBoard() {
    this.selectorService.reset();
  }

  onCellUnclick(): void {
    this.isLeftMouseDown = false;
    this.isRightMouseDown = false;
    this.isShiftDown = false;
  }

  saveBoard(): void {
    this.isSaving = true;

    const validation = this.boardService.validateBoard(this.board);
    if (!validation.isValid) {
      alert(`Validation échouée:\n${validation.message}`);
      this.isSaving = false;
      return;
    }

    const payload = this.boardService.getBoardPayload(this.board);

    this.gameService.createGame(payload).subscribe({
      next: () => {
        this.isSaving = false;
        alert('Jeu sauvegardé avec succès!');
      },

      error: (err: HttpErrorResponse) => {
        this.isSaving = false;
        const body = err.error as Partial<GameInvalidResponse> | undefined;
        const msg = body?.message ?? (typeof err.error === 'string' ? err.error : null) ?? `Erreur HTTP ${err.status}`;
        alert(`Erreur de sauvegarde: ${msg}`);
      },
    });

    alert('Jeu enregistré avec succès!');
    this.isSaving = false;
  }

  preventContext(event: MouseEvent) {
    event.preventDefault();
  }
}
