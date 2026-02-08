import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BASE_ATTACK, BASE_DEFENSE, BONUS_RAPIDITE, BONUS_VIE, DICE_D4, DICE_D6, RANDOM_THRESHOLD } from '@app/constants/consts';
import { GameService } from '@app/services/game/game.service';
import { GridUtilsService } from '@app/services/grid-utils.service';
import { Game } from '@common/game';

@Component({
    selector: 'app-game-creation-page',
    templateUrl: './game-creation-page.component.html',
    styleUrls: ['./game-creation-page.component.scss'],
    imports: [CommonModule, ReactiveFormsModule, RouterLink],
})
export class GameCreationPageComponent implements OnInit {

    showCreateCharacterForm: boolean = false;
    showGameList: boolean = true;
    avatarLoaded: boolean = false;
    createdCharacter: object | null = null;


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
        listIndex: 0,
        objects: { spawn: [] },
        previewImage: '',
    };
    loadGames(): void {
        this.gameService.getAllGames().subscribe({
            next: (games) => {
                if (games) {
                    this.gameList = games.filter(g => !g.isHidden);
                    this.length = games.length;
                }
            },
            error: () => {
                alert('Impossible de charger la liste des jeux. Vérifie ta connexion et réessaie.');
            },
        });
    }
    createGrid(game: Game): number[] {
        return this.gridUtilsService.createGrid(game);
    }
    dices: string[] = ['d4', 'd6'];
    bonusOptions: string[] = ['vie', 'rapidite'];

    characterForm: FormGroup = new FormGroup({
        name: new FormControl(''),
    });

    avatars: string[] = [
        'assets/avatars/Zeus.png',
        'assets/avatars/Hera.png',
        'assets/avatars/Poseidon.png',
        'assets/avatars/Athena.png',
        'assets/avatars/Apollo.png',
        'assets/avatars/Artemis.png',
        'assets/avatars/Ares.png',
        'assets/avatars/Aphrodite.png',
        'assets/avatars/Hermes.png',
        'assets/avatars/Dionysus.png',
        'assets/avatars/Hephaestus.png',
        'assets/avatars/Demeter.png',
    ];

    onAvatarLoad(): void {
        this.avatarLoaded = true;
    }

    createCharacter(): void {

        if (this.characterForm.valid) {
            const formData = this.characterForm.value;

            // Créer l'objet personnage avec les attributs finaux
            const character = {
                name: formData.name,
                avatar: formData.avatar,
                vie: formData.bonusBase === this.bonusOptions[0] ? BONUS_VIE : BONUS_RAPIDITE,
                rapidite: formData.bonusBase === this.bonusOptions[1] ? BONUS_VIE : BONUS_RAPIDITE,
                attaque: {
                    base: BASE_ATTACK,
                    dice: formData.attaqueDice,
                },
                defense: {
                    base: BASE_DEFENSE,
                    dice: formData.defenseDice,
                },
            };
            this.createdCharacter = character;
        }

    };
    randomNames: string[] = [
        'Zeus',
        'Hera',
        'Poseidon',
        'Athena',
        'Apollo',
        'Artemis',
        'Ares',
        'Aphrodite',
        'Hermes',
        'Dionysus',
        'Hephaestus',
        'Demeter',
    ];


    generateRandomCharacter(): void {
        const randomName = this.randomNames[Math.floor(Math.random() * this.randomNames.length)];
        const randomAvatar = this.avatars[Math.floor(Math.random() * this.avatars.length)];
        const randomBonus = Math.random() < RANDOM_THRESHOLD ? this.bonusOptions[0] : this.bonusOptions[1];
        const randomAttaqueDice = this.dices[Math.floor(Math.random() * this.dices.length)];
        const randomDefenseDice = randomAttaqueDice === this.dices[0] ? this.dices[1] : this.dices[0];

        this.characterForm.patchValue({
            name: randomName,
            avatar: randomAvatar,
            bonusBase: randomBonus,
            attaqueDice: randomAttaqueDice,
            defenseDice: randomDefenseDice,
        });
    }
    constructor(
        private readonly gameService: GameService,
        private readonly gridUtilsService: GridUtilsService,
    ) {
        this.characterForm = new FormGroup({
            name: new FormControl('', { validators: [Validators.required], nonNullable: true }),
            avatar: new FormControl('', { validators: [Validators.required], nonNullable: true }),
            bonusBase: new FormControl('', { validators: [Validators.required], nonNullable: true }),
            attaqueDice: new FormControl('', { validators: [Validators.required], nonNullable: true }),
            defenseDice: new FormControl('', { validators: [Validators.required], nonNullable: true }),
        }, { validators: this.diceValidator });
    }
    createGameCreationForm(): void {
        this.showCreateCharacterForm = true;
        this.showGameList = false;
    }
    closeGameCreationForm(): void {
        this.showCreateCharacterForm = false;
        this.showGameList = true;
    }

    ngOnInit(): void {
        // Écouter les changements pour mettre à jour l'aperçu
        this.characterForm.get('attaqueDice')?.valueChanges.subscribe(() => {
            this.updateAttackDice();
        });
        this.characterForm.get('defenseDice')?.valueChanges.subscribe(() => {
            this.updateDefenseDice();
        });
        this.loadGames();

    }

    /*
     Validateur personnalisé pour s'assurer que les dés sont différents
     */
    diceValidator(control: AbstractControl): { [key: string]: boolean } | null {
        if (!(control instanceof FormGroup)) return null;
        const attaqueDice = control.get('attaqueDice')?.value;
        const defenseDice = control.get('defenseDice')?.value;

        if (attaqueDice && defenseDice && attaqueDice === defenseDice) {
            return { sameDice: true };
        }
        return null;
    }

    /**
     * Met à jour automatiquement le dé de défense si le même dé est sélectionné
     */
    updateAttackDice(): void {
        const attaqueDice = this.characterForm.get('attaqueDice')?.value;
        const defenseDice = this.characterForm.get('defenseDice')?.value;

        if (attaqueDice === defenseDice) {
            const newDefenseDice = attaqueDice === this.dices[0] ? this.dices[1] : this.dices[0];
            this.characterForm.patchValue({ defenseDice: newDefenseDice }, { emitEvent: false });
        }
    }
    updateDefenseDice(): void {
        const defenseDice = this.characterForm.get('defenseDice')?.value;
        const attaqueDice = this.characterForm.get('attaqueDice')?.value;

        if (defenseDice === attaqueDice) {
            const newAttaqueDice = attaqueDice === this.dices[0] ? this.dices[1] : this.dices[0];
            this.characterForm.patchValue({ attaqueDice: newAttaqueDice }, { emitEvent: false });
        }
    }
    /**
     * Calcule la valeur de Vie
     */
    calculateVie(): string {
        let vie = 6; // Valeur de base

        if (this.characterForm.get('bonusBase')?.value === 'vie') {
            vie += 2;
        }

        return vie.toString();
    }

    /**
     * Calcule la valeur de Rapidité
     */
    calculateRapidite(): string {
        let rapidite = 6; // Valeur de base

        if (this.characterForm.get('bonusBase')?.value === 'rapidite') {
            rapidite += 2;
        }

        return rapidite.toString();
    }

    /**
     * Calcule la valeur d'Attaque
     */
    calculateAttaque(): string {
        const base = BASE_ATTACK;
        const attaqueDice = this.characterForm.get('attaqueDice')?.value;

        if (attaqueDice === this.dices[0]) {
            return `${base} + D4 (${base}-${base + DICE_D4})`;
        } else if (attaqueDice === this.dices[1]) {
            return `${base} + D6 (${base}-${base + DICE_D6})`;
        }

        return base.toString();
    }

    /**
     * Calcule la valeur de Défense
     */
    calculateDefense(): string {
        const base = BASE_DEFENSE;
        const defenseDice = this.characterForm.get('defenseDice')?.value;

        if (defenseDice === this.dices[0]) {
            return `${base} + D4 (${base}-${base + DICE_D4})`;
        } else if (defenseDice === this.dices[1]) {
            return `${base} + D6 (${base}-${base + DICE_D6})`;
        }

        return base.toString();

    }
} 
