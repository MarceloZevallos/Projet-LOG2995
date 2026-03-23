import { Component, HostListener, OnInit, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Cell, CellClickEvent } from '@app/classes/cell';

import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { EditorSelectorComponent } from '@app/components/editor-selector/editor-selector.component';

import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { Board } from '@app/interfaces/board';
import { BoardValidation } from '@app/interfaces/board-validation';
import { SelectorItem } from '@app/interfaces/selector-item';

import { CommonModule } from '@angular/common';
import { ToastComponent } from '@app/components/toast/toast.component';
import { KeyboardKey, MAX_LENGTH_DESCRIPTION, MAX_LENGTH_NAME } from '@app/constants/editor.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import { AppMaterialModule } from '@app/modules/material.module';
import { EditorMouseService } from '@app/services/editor/editor-mouse.service';
import { EditorBoardFacadeService } from '@app/services/editor/editor-board-facade.service';
import { SelectorService } from '@app/services/editor/selector.service';

@Component({
  selector: 'app-editor-page',
  imports: [EditorGridComponent, EditorSelectorComponent, CommonModule, ReactiveFormsModule, RouterLink, AppMaterialModule, ToastComponent],
  templateUrl: './editor-page.component.html',
  styleUrl: './editor-page.component.scss',
  providers: [EditorBoardFacadeService],
})
export class EditorPageComponent implements OnInit {
  private readonly editorBoardFacade = inject(EditorBoardFacadeService);
  private readonly selectorService = inject(SelectorService);
  private readonly mouseService = inject(EditorMouseService);
  readonly maxNameLength = MAX_LENGTH_NAME;
  readonly maxDescriptionLength = MAX_LENGTH_DESCRIPTION;
  readonly metaForm = this.editorBoardFacade.metaForm;
  readonly routeLinks = APP_ROUTE_LINKS;

  ngOnInit(): void {
    void this.editorBoardFacade.initialize();
  }

  get tiles(): SelectorTile[] {
    return this.selectorService.tiles;
  }

  get objects(): SelectorObject[] {
    return this.selectorService.objects;
  }

  get board(): Board | null {
    return this.editorBoardFacade.board();
  }

  get boardValidation(): BoardValidation {
    return this.editorBoardFacade.getBoardValidation();
  }

  @HostListener('mouseup')
  onMouseUp(): void {
    this.mouseService.resetMouseState();
  }

  @HostListener('window:keydown', ['$event'])
  onShiftDown(event: KeyboardEvent): void {
    if (event.key === KeyboardKey.Shift) {
      this.mouseService.handleShiftDown(this.mouseService.lastCellHovered);
    }
  }

  @HostListener('window:keyup', ['$event'])
  onShiftUp(event: KeyboardEvent): void {
    if (event.key === KeyboardKey.Shift) {
      this.mouseService.handleShiftUp(this.mouseService.lastCellHovered);
    }
  }


  onItemClick(item: SelectorItem): void {
    this.selectorService.deactivateItems();
    item.isActive = true;
  }

  onCellClick(eventData: CellClickEvent): void {
    const { cell, event } = eventData;
    this.mouseService.handleCellClick(cell, event);
  }

  onCellMouseEnter(cell: Cell): void {
    if (!this.board) return;
    this.mouseService.handleCellMouseEnter(cell, this.board.grid);
  }

  async reset(): Promise<void> {
    await this.editorBoardFacade.reset();
  }

  onCellUnclick(): void {
    this.mouseService.resetAllState();
  }

  saveBoard(): void {
    this.editorBoardFacade.saveBoard();
  }

  preventContext(event: MouseEvent): void {
    event.preventDefault();
  }
}
