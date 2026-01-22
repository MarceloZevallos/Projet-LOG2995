import { Component } from '@angular/core';
import { Grid } from '@app/classes/grid';
import { SelectorItem, tiles } from '@app/classes/selector-item';
import { EditorGridComponent } from "@app/components/editor-grid/editor-grid.component";
import { EditorSelectorItemComponent } from "@app/components/editor-selector-item/editor-selector-item.component";

@Component({
  selector: 'app-editor-page',
  imports: [EditorGridComponent, EditorSelectorItemComponent],
  templateUrl: './editor-page.component.html',
  styleUrl: './editor-page.component.scss',
})
export class EditorPageComponent {
  tiles: SelectorItem[] = tiles;
  items: SelectorItem[] = tiles;
  grid: Grid = new Grid("large");

  deactivateItems() {
    for (let item of this.items) {
      item.isActive = false
    }
  }

  onItemClick(item: SelectorItem) {
    this.deactivateItems();
    item.isActive = true;
  }

  ngOnInit() {
    this.deactivateItems();
  }
}