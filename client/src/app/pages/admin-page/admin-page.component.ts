import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';


@Component({
    selector: 'app-admin-page',
    templateUrl: './admin-page.component.html',
    styleUrls: ['./admin-page.component.scss'],
    imports: [CommonModule, FormsModule],
})
export class AdminPageComponent implements OnInit {

    showCreateGameForm = false;
    newGame = {
        name: '',
        description: '',
        size: 10,
        mode: 1,
        isHidden: false,
    };

    constructor(private readonly gameService: GameService) {}
    //gameList: Game[] = [];
    length: number = 0;

    //test
    gameList: Game[] = [
        {
            _id: '1',
            name: 'Jeu de test 1',
            description: 'Description 1',
            size: 10,
            mode: 1,
            grid: [[1, 2]],
            listIndex: 0,
            isHidden: false,
            lastModified: new Date('2026-01-11'),
        },
        {
            _id: '2',
            name: 'Jeu de test 2',
            description: 'Description 2',
            size: 15,
            mode: 2,
            grid: [[3, 4]],
            listIndex: 1,
            isHidden: true,
            lastModified: new Date('2026-01-10'),
        },
    ];
    //test

    ngOnInit(): void {
        this.loadGames();
    }

    loadGames(): void {
        this.gameService.getAllGames().subscribe({
            next: (games) => {
                if (games) {
                    this.gameList = games;
                    this.length = games.length;
                }
            },
            error: (error) => {
                console.error('Erreur:', error);
            }
        });
    }

    changeVisibility(game: Game): void {

        this.gameService.changeVisibility(game).subscribe({
            next: (updatedGame) => {
                if (updatedGame) {
                    game.isHidden = updatedGame.isHidden;
                }
            },
            error: (error) => {
                console.error('Erreur:', error);
            }
        });
    }

    deleteGame(game: Game): void {
        console.log("call");
        const confirmation = confirm(`Êtes-vous sûr de vouloir supprimer la partie "${game.name}" ?`);
        if (confirmation) {
            console.log(this.gameList);

            this.gameService.deleteGame(game).subscribe({

                next: () => {
                    console.log("Game delete");
                    this.gameList = this.gameList.filter(g => g._id !== game._id);
                    this.length = this.gameList.length;
                },
                error: (error) => {
                    console.error('Erreur:', error);
                }

            })

        }
    }

    openCreateGameForm(): void {
        this.showCreateGameForm = true;
    }

    closeCreateGameForm(): void {
        this.showCreateGameForm = false;
    }

    createGame(): void {
        this.gameService.createGame(this.newGame).subscribe({
            next: (createdGame) => {
                this.gameList.push(createdGame);
                this.showCreateGameForm = false;
            },
            error: (error) => {
                console.error('Erreur:', error);
            }
        });
    }
}