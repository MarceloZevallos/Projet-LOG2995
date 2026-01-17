import { Component } from '@angular/core';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';


@Component({
    selector: 'app-admin-page',
    templateUrl: './admin-page.component.html',
    styleUrls: ['./admin-page.component.scss'],
    imports: [],
})
export class AdminPageComponent {


    constructor(private readonly gameService: GameService) {}
    gameList: Game[] = [];
    length: number = 0;


    ngOnInit(): void {
        this.loadGames();
    }

    loadGames(): void {
        console.log("call");
        this.gameService.getAllGames().subscribe({
            next: (games) => {
                this.gameList = games;
                this.length = games.length;
            }
        });
    }
}