import { Component, Input } from '@angular/core';
import { Grid } from '@app/classes/grid';

@Component({
  selector: 'app-editor-grid',
  imports: [],
  templateUrl: './editor-grid.component.html',
  styleUrl: './editor-grid.component.scss',
})
export class EditorGridComponent {
  @Input() grid!: Grid;
}
