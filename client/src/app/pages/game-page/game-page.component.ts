import { Component } from '@angular/core';

import { PlayAreaComponent } from '@app/components/play-area/play-area.component';
import { SidebarComponent } from '@app/components/sidebar/sidebar.component';


@Component({
    selector: 'app-game-page',
    templateUrl: './board-page.component.html',
    styleUrls: ['./board-page.component.scss'],
    imports: [SidebarComponent, PlayAreaComponent],
})
export class GamePageComponent {};
