import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SelectorTile } from '@app/classes/selector-tile';

@Component({
  selector: 'app-selector-tile',
  imports: [],
  templateUrl: './selector-tile.component.html',
  styleUrl: './selector-tile.component.scss',
})
export class SelectorTileComponent {
  @Input({ required: true }) item!: SelectorTile;
  @Output() itemClicked = new EventEmitter<SelectorTile>();

  onClick() {
    this.itemClicked.emit(this.item);
  }
}
