import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SelectorItem } from '@app/interfaces/selector-item';
import { SelectorObjectComponent } from '@app/components/selector-object/selector-object.component';
import { SelectorTileComponent } from '@app/components/selector-tile/selector-tile.component';
import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';

@Component({
  selector: 'app-editor-selector',
  imports: [SelectorTileComponent, SelectorObjectComponent],
  templateUrl: './editor-selector.component.html',
  styleUrl: './editor-selector.component.scss',
})
export class EditorSelectorComponent {
  @Input({ required: true }) items!: SelectorItem[];
  @Input({ required: true }) title!: string;
  @Output() itemClicked = new EventEmitter<SelectorItem>();

  isObject(item: SelectorItem): item is SelectorObject {
    return item instanceof SelectorObject;
  }

  isTile(item: SelectorItem): item is SelectorTile {
    return item instanceof SelectorTile;
  }
}
