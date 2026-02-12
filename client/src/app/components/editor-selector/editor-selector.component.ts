import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SelectorItemComponent } from '@app/components/selector-item/selector-item.component';
import { SelectorItem } from '@app/interfaces/selector-item';

@Component({
  selector: 'app-editor-selector',
  imports: [SelectorItemComponent],
  templateUrl: './editor-selector.component.html',
  styleUrl: './editor-selector.component.scss',
})
export class EditorSelectorComponent {
  @Input({ required: true }) items!: SelectorItem[];
  @Input({ required: true }) title!: string;
  @Output() itemClicked = new EventEmitter<SelectorItem>();
}
