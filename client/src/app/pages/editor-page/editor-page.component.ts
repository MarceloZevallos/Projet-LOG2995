import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { EditorSelectorComponent } from '@app/components/editor-selector/editor-selector.component';
import { SelectorItem } from '@app/interfaces/selector-item';
import { GridService } from '@app/services/grid.service';
import { SelectorService } from '@app/services/selector.service';

@Component({
  selector: 'app-editor-page',
  standalone: true,
  imports: [EditorGridComponent, EditorSelectorComponent, CommonModule],
  templateUrl: './editor-page.component.html',
  styleUrl: './editor-page.component.scss',
})

export class EditorPageComponent implements OnInit {
  gridService = inject(GridService);
  selectorService = inject(SelectorService);

  grid!: Grid;
  tiles!: SelectorTile[];
  objects!: SelectorObject[];

  onItemClick(item: SelectorItem) {
    this.selectorService.deactivateItems();
    item.isActive = true;
  }

  onCellClick(data: { cell: Cell, event: MouseEvent }) {
    const { cell, event } = data;
    event.preventDefault();

    const activeItem = this.selectorService.getActiveItem();
    const button = event.button;

    if (button === 0) {
      if (activeItem)
        activeItem.apply(cell);
    } else if (button === 2) {
      if (!event.shiftKey)
        cell.resetTile();
      else
        cell.resetObject();
    }
  }

  resetBoard() {
    this.grid = this.gridService.createGrid();
  }

  ngOnInit() {
    this.grid = this.gridService.createGrid();
    this.selectorService.initItems(this.grid.size);
    this.tiles = this.selectorService.tiles;
    this.objects = this.selectorService.objects;
  }
}