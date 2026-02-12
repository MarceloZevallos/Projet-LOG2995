import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, HostListener, inject, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Cell } from '@app/classes/cell';
import { SizeKey } from '@app/classes/grid';

import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { EditorSelectorComponent } from '@app/components/editor-selector/editor-selector.component';

import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { Board } from '@app/interfaces/board';
import { SelectorItem } from '@app/interfaces/selector-item';
import { BoardService } from '@app/services/board.service';
import { EditBoardService } from '@app/services/edit-board.service';

import { CommonModule } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { MAX_LENGTH_DESCRIPTION, MAX_LENGTH_NAME } from '@app/constants/consts';
import { AppMaterialModule } from '@app/modules/material.module';
import { GameService } from '@app/services/game/game.service';
import { SelectorService } from '@app/services/selector.service';
import { Game } from '@common/game';

type CellClickEvent = { cell: Cell; event: MouseEvent };

type InvalidReason = { code: string; detail?: string };
type GameInvalidResponse = { message: string; reasons?: InvalidReason[] };

enum MouseButton {
  Primary = 0,
  Secondary = 2,
}
enum DialogMessages {
  InvalidForm = 'Veuillez remplir un nom et une description valides.',
  SaveSuccess = 'Jeu sauvegardé avec succès!',
}

@Component({
  selector: 'app-editor-page',
  imports: [EditorGridComponent, EditorSelectorComponent, CommonModule, ReactiveFormsModule, RouterLink, AppMaterialModule],
  templateUrl: './editor-page.component.html',
  styleUrl: './editor-page.component.scss',
})

export class EditorPageComponent implements OnInit {
  private readonly selectorService = inject(SelectorService);
  private readonly gameService = inject(GameService);
  private readonly boardService = inject(BoardService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly matDialog = inject(MatDialog);
  private readonly router = inject(Router);
  editService = inject(EditBoardService);

  board: Board = this.boardService.createBoard();
  isSaving = false;
  isLeftMouseDown: boolean;
  isRightMouseDown: boolean;
  isShiftDown: boolean;
  lastCellHovered: Cell;
  isLoading = true;
  dialogMessage = '';

  metaForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_LENGTH_NAME)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_LENGTH_DESCRIPTION)] }),
  });

  ngOnInit(): void {
    void this.init();
  }

  private async init(): Promise<void> {
    try {
      const id = this.getEditBoardId();
      this.isLoading = true;
      if (!id) {
        const isDefaultConfig = this.boardService.config.size === 'Small' && this.boardService.config.mode === 'classic';
        if (isDefaultConfig) {
          const storageSize = sessionStorage.getItem('size') as SizeKey;
          const storageMode = sessionStorage.getItem('mode') ?? 'classic';
          this.boardService.setConfig(storageMode, storageSize);
        }
        this.board = this.boardService.createBoard();
        Cell.nextId = 0;
        this.selectorService.initItems(this.board.grid.size);
        this.isSaving = false;
        this.changeDetectorRef.markForCheck();
      } else {
        sessionStorage.setItem('id', id);
        this.editService.boardId = id;
        const board = await this.editService.getBoard();
        if (board) {
          this.board = board;
          this.metaForm.patchValue({
            name: board.name,
            description: board.description,
          });
          const objects = this.editService.objects ?? { spawn: [] };
          this.selectorService.initItemsEdit(this.board, objects);
          this.changeDetectorRef.markForCheck();
        }
      }
      this.isLoading = false;
    } catch (err) {
      alert(`Failed to load board: ${err}`);
      this.isLoading = false;
    }
  }

  getEditBoardId(): string | undefined {
    let id = this.editService.boardId;
    if (id) return id;
    else id = sessionStorage.getItem('id') ?? undefined;
    if (id !== 'undefined') return id;
    return undefined;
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
    if (event.key === 'Shift' && !this.isShiftDown) {
      this.isShiftDown = true;
      if (this.isRightMouseDown && this.lastCellHovered) {
        this.lastCellHovered.resetObject();
      }
    }
  }

  @HostListener('window:keyup', ['$event'])
  onShiftUp(event: KeyboardEvent) {
    if (event.key === 'Shift' && this.isShiftDown) {
      this.isShiftDown = false;
      if (this.isRightMouseDown && this.lastCellHovered) {
        this.lastCellHovered.resetTile();
      }
    }
  }

  @ViewChild('infoDialogContent')
  private readonly infoDialogContentRef!: TemplateRef<HTMLElement>;

  onItemClick(item: SelectorItem) {
    this.selectorService.deactivateItems();
    item.isActive = true;
  }

  onCellClick(eventData: CellClickEvent): void {
    const { cell, event } = eventData;
    event.preventDefault();
    const button = event.button;
    this.lastCellHovered = cell;

    const activeItem = this.selectorService.getActiveItem();
    if (button === MouseButton.Primary) {
      this.isLeftMouseDown = true;
      if (activeItem)
        activeItem.apply(cell);
    } else if (button === MouseButton.Secondary) {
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

  async reset() {
    const boardId = this.getEditBoardId();
    if (boardId) {
      this.editService.boardId = boardId;
      const board = await this.editService.getBoard();
      if (board) {
        this.board = board;
        this.metaForm.patchValue({
          name: board.name,
          description: board.description,
        });
        const objects = this.editService.objects ?? { spawn: [] };
        this.selectorService.initItemsEdit(this.board, objects);
        this.changeDetectorRef.markForCheck();
      }
    } else {
      this.resetNewBoard();
      this.board = this.boardService.createBoard();
    }
  }

  resetNewBoard(): void {
    Cell.nextId = 0;
    this.selectorService.initItems(this.board.grid.size);
    this.isSaving = false;
    this.changeDetectorRef.markForCheck();
  }

  onCellUnclick(): void {
    this.isLeftMouseDown = false;
    this.isRightMouseDown = false;
    this.isShiftDown = false;
  }

  saveBoard(): void {
    this.isSaving = true;
    if (this.metaForm.invalid) {
      this.metaForm.markAllAsTouched();
      this.isSaving = false;
      this.openDialog(DialogMessages.InvalidForm);
      return;
    }

    const { name, description } = this.metaForm.getRawValue();
    this.board.name = name;
    this.board.description = description;

    const validation = this.boardService.validateBoard(this.board);
    if (!validation.isValid) {
      this.openDialog(`Erreur de sauvegarde ici: ${validation.message}`);
      this.isSaving = false;
      return;
    }

    const payload = this.boardService.boardToPayload(this.board);

    const boardId = this.getEditBoardId();
    if (boardId) {
      const response = this.gameService.updateGame(boardId, payload);
      response.subscribe({
        next: () => {
          this.isSaving = false;
          this.openDialog(DialogMessages.SaveSuccess);
        },
        error: (err: HttpErrorResponse) => {
          this.isSaving = false;
          const body = err.error as Partial<GameInvalidResponse> | undefined;
          const msg = body?.message ?? (typeof err.error === 'string' ? err.error : null) ?? `Erreur HTTP ${err.status}`;
          this.openDialog(`Erreur de sauvegarde: ${msg}`);
        },
      });
    } else {
      const response = this.gameService.createGame(payload);
      response.subscribe({
        next: (game: Game) => {
          const newBoardId = game._id;
          this.editService.boardId = newBoardId;
          if (newBoardId) sessionStorage.setItem('id', newBoardId);
          this.isSaving = false;
          this.openDialog(DialogMessages.SaveSuccess);
        },
        error: (err: HttpErrorResponse) => {
          this.isSaving = false;
          const body = err.error as Partial<GameInvalidResponse> | undefined;
          const msg = body?.message ?? (typeof err.error === 'string' ? err.error : null) ?? `Erreur HTTP ${err.status}`;
          this.openDialog(`Erreur de sauvegarde: ${msg}`);
        },
      });
    }
  }

  preventContext(event: MouseEvent) {
    event.preventDefault();
  }

  private openDialog(message: string): void {
    this.dialogMessage = message;
    const dialogRef = this.matDialog.open(this.infoDialogContentRef);
    dialogRef.afterClosed().subscribe(() => {
      if (message === DialogMessages.SaveSuccess) {
        this.router.navigate(['/administrator']);
      }
    });
  }

}
