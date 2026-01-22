import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SelectorItem } from '@app/classes/selector-item';

@Component({
  selector: 'app-editor-selector-item',
  imports: [],
  templateUrl: './editor-selector-item.component.html',
  styleUrl: './editor-selector-item.component.scss',
})
export class EditorSelectorItemComponent {
  @Input() item!: SelectorItem;
  @Output() itemClicked = new EventEmitter<SelectorItem>();

  onClick() {
    this.itemClicked.emit(this.item);
  }
}
