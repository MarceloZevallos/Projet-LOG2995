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

    //test
    /*gameList: Game[] = [
        {
            _id: '1',
            name: 'Jeu de test 1',
            description: 'Description 1',
            size: 10,
            mode: 1,
            grid: [[10, 10]],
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
            grid: [[15, 15]],
            listIndex: 1,
            isHidden: true,
            lastModified: new Date('2026-01-10'),
        },
    ];*/
    //test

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
        //this.createGrid(this.gameList[0]);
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
        this.router.navigate([`editor/${game.name}`]);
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