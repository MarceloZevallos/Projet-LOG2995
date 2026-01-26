import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router } from '@angular/router';
import { GAME_SIZES } from '@app/interfaces/game-config';
import { GameState } from '@app/interfaces/game-state';
import { BoardCreationService } from '@app/services/board-creation.service';
import { GameGridService } from '@app/services/game-grid.service';

@Component({
    selector: 'app-game-editor',
    templateUrl: './game-editor.component.html',
    styleUrls: ['./game-editor.component.scss'],
    standalone: true,
    imports: [CommonModule, MatButtonModule, MatCardModule, MatToolbarModule],
})
export class GameEditorComponent implements OnInit {
    gameState: GameState | null = null;
    gridSize = 10;
    cellSize = 40;
    isShiftPressed = false;

    constructor(
        private gameGridService: GameGridService,
        private BoardCreationService: BoardCreationService,
        private router: Router,
    ) {}

    ngOnInit(): void {
        const existingState = this.BoardCreationService.consumeExistingGameState();
        const newGameConfiguration = this.BoardCreationService.consumeNewGameConfig();

        if (existingState) {
            this.gameGridService.loadState(existingState);
            this.gridSize = existingState.grid.size;
        } else if (newGameConfiguration) {
            const sizeInfo = GAME_SIZES[newGameConfiguration.size];
            this.gridSize = sizeInfo.gridSize;
            this.gameGridService.initializeGrid(this.gridSize);
        } else {
            this.gridSize = 10;
            this.gameGridService.initializeGrid(this.gridSize);
        }

        this.gameGridService.gameState$.subscribe((state) => {
            if (state) this.gameState = state;
        });
    }

    @HostListener('window:keydown', ['$event'])
    onKeyDown(event: KeyboardEvent): void {
        if (event.key === 'Shift') this.isShiftPressed = true;
    }

    @HostListener('window:keyup', ['$event'])
    onKeyUp(event: KeyboardEvent): void {
        if (event.key === 'Shift') this.isShiftPressed = false;
    }

    onCellMouseDown(x: number, y: number, event: MouseEvent): void {
        this.handleCellInteraction(x, y, event);
    }

    private handleCellInteraction(x: number, y: number, event: MouseEvent): void {
        event.preventDefault();
        const button = event.button; // 0 = left click, 2 = right click

        if (button === 0) {
            // Left click: place tile or object
            this.placeTileOrObject(x, y);
        } else if (button === 2) {
            // Right click: remove
            if (this.isShiftPressed) {
                // Shift+Right-click: remove object only
                this.gameGridService.removeObject(x, y);
            } else {
                // Right-click: remove tile
                this.gameGridService.removeTile(x, y);
            }
        }
    }

    private placeTileOrObject(x: number, y: number): void {
        if (!this.gameState) return;
        if (this.gameState.selectedTool === 'spawn') {
            this.gameGridService.placeObject(x, y);
        } else {
            this.gameGridService.placeTile(x, y, this.gameState.selectedTool as 'terrain' | 'wall');
        }
    }

    selectTool(tool: 'terrain' | 'wall' | 'spawn'): void {
        this.gameGridService.setSelectedTool(tool);
    }

    resetGame(): void {
        this.gameGridService.resetGrid();
    }

    saveGame(): void {
        if (!this.gameState) return;
        const validation = this.validateGame();
        if (!validation.isValid) {
            alert(`Erreur de sauvegarde: ${validation.message}`);
            return;
        }
        console.log('Saving game:', this.gameState);
        alert('Jeu sauvegardé avec succès!');
    }

    private validateGame(): { isValid: boolean; message: string } {
        if (!this.gameState) {
            return { isValid: false, message: 'L\'état du jeu est invalide.' };
        }

        const minSpawns = 2;
        const maxSpawns = this.gameState.maxSpawns;
        const currentSpawns = this.gameState.spawnCount;

        if (currentSpawns < minSpawns) {
            return {
                isValid: false,
                message: `Vous devez placer au minimum ${minSpawns} points de départ (actuellement ${currentSpawns}).`,
            };
        }

        if (currentSpawns > maxSpawns) {
            return {
                isValid: false,
                message: `Vous avez dépassé le maximum de ${maxSpawns} points de départ.`,
            };
        }

        return { isValid: true, message: '' };
    }

    goBack(): void {
        this.router.navigate(['/home']);
    }
}