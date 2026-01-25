import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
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


    constructor(private readonly gameService: GameService, private router: Router) {}
    gameList: Game[] = [];
    length: number = 0;


    newGame: Game = {
        name: '',
        description: '',
        size: 10,
        mode: 1,
        grid: [[]],
        isHidden: false,
        lastModified: new Date(0),
        listIndex: this.gameList.length + 1,
    };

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

    createGrid(game: Game): any[] {
        const taille = game.size;
        const gridArray = [];
        for (let i = 0; i < taille * taille; i++) {
            gridArray.push(i);
        }
        return gridArray;
    }

    enterEditionMode(game: Game): void {
        //this.router.navigate([`editor/${game.name}`]);
        this.router.navigate([`editor/`]);
    }

    changeVisibility(game: Game): void {

        this.gameService.changeVisibility(game).subscribe({
            next: (updatedGame) => {
                if (updatedGame) {
                    console.log('game is hidden is now: ', updatedGame.isHidden);
                    game.isHidden = updatedGame.isHidden;
                }
            },
            error: (error) => {
                console.error('Erreur:', error);
            }
        });
    }

    deleteGame(game: Game): void {
        const confirmation = confirm(`Êtes-vous sûr de vouloir supprimer le jeu "${game.name}" ?`);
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
                createdGame.lastModified = new Date();
                this.gameList.push(createdGame);
                this.closeCreateGameForm();
            },
            error: (error) => {
                console.error('Erreur:', error);
                this.closeCreateGameForm();
            }
        });
    }
}