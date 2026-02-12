import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SelectorObject } from '@app/classes/selector-object';

@Component({
  selector: 'app-selector-object',
  imports: [],
  templateUrl: './selector-object.component.html',
  styleUrl: './selector-object.component.scss',
})
export class SelectorObjectComponent {
  @Input({ required: true }) item!: SelectorObject;
  @Output() itemClicked = new EventEmitter<SelectorObject>();

  onClick() {
    this.itemClicked.emit(this.item);
  }

  isUsedObject(): boolean {
    return this.item.placedAmount === this.item.maxAmount;;
  }
}
