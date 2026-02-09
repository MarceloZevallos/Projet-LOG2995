import { NgClass } from '@angular/common';
import { Component, inject, signal, TemplateRef, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { MATERIAL_DEFAULT_PREBUILT_THEME, MATERIAL_PREBUILT_THEMES, PAYLOAD_VALUE } from '@app/constants/consts';
import { AppMaterialModule } from '@app/modules/material.module';
import { GameService } from '@app/services/game/game.service';

type InvalidReason = {
    code: string;
    details?: string;
};

type GameInvalidResponse = {
    message: string;
    reasons: InvalidReason[];
};

@Component({
    selector: 'app-material-page',
    templateUrl: './material-page.component.html',
    styleUrls: ['./material-page.component.scss'],
    imports: [AppMaterialModule, FormsModule, NgClass],
})

export class MaterialPageComponent {
    @ViewChild('merciDialogContent')
    private readonly merciDialogContentRef: TemplateRef<HTMLElement>;

    readonly themes = MATERIAL_PREBUILT_THEMES;

    favoriteTheme: string = MATERIAL_DEFAULT_PREBUILT_THEME.value;

    private readonly router = inject(Router);

    name = '';
    description = '';

    saveStatus = signal<string>('');
    invalidReasons = signal<InvalidReason[]>([]);

    constructor(private readonly matDialog: MatDialog, private readonly gameService: GameService) {}


    onLikeTheme(): void {
        this.matDialog.open(this.merciDialogContentRef);
    }

    onSave(): void {
        this.saveStatus.set('Enregistrement en cours...');
        this.invalidReasons.set([]);

        const payload = {
            name: this.name.trim(),
            description: this.description.trim(),
            grid: this.buildDefaultGrid(PAYLOAD_VALUE, PAYLOAD_VALUE),
            objects: { spawn: [] },
        };

        this.gameService.createGame(payload).subscribe({
            next: () => {
                this.saveStatus.set('Enregistré avec succès!');
                this.router.navigate(['/material']);
            },
            error: (err) => {
                const payloadErr = err?.error as GameInvalidResponse | undefined;

                if (payloadErr?.message === 'GAME_INVALID' && Array.isArray(payloadErr.reasons)) {
                    this.saveStatus.set('Jeu invalide.');
                    this.invalidReasons.set(payloadErr.reasons);
                    return;
                }
                this.saveStatus.set("Erreur lors de l'enregistrement.");
            },
        });
    }

    onBack() {
        this.router.navigate(['/home']);
    }

    private buildDefaultGrid(rows: number, cols: number): number[][] {
        return Array.from({ length: rows }, () => Array.from({ length: cols }, () => 1));
    }
}
