import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

@Component({
    selector: 'app-game-creation-page',
    templateUrl: './game-creation-page.component.html',
    styleUrls: ['./game-creation-page.component.scss'],
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule],
})
export class GameCreationPageComponent implements OnInit {

    showCreateCharacterForm: boolean = false;
    avatarLoaded: boolean = false;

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
        'assets/avatars/Demeter.png'
    ];

    onAvatarLoad(): void {
        this.avatarLoaded = true;
    }

    createCharacter(event: Event): void {

        if (this.characterForm.valid) {
            const formData = this.characterForm.value;

            // Créer l'objet personnage avec les attributs finaux
            const character = {
                name: formData.name,
                avatar: formData.avatar,
                vie: formData.bonusBase === 'vie' ? 8 : 6,
                rapidite: formData.bonusBase === 'rapidite' ? 8 : 6,
                attaque: {
                    base: 4,
                    dice: formData.attaqueDice
                },
                defense: {
                    base: 4,
                    dice: formData.defenseDice
                }
            };
            console.log('Personnage créé:', character);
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
        'Demeter'
    ];

    generateRandomCharacter(): void {
        const randomName = this.randomNames[Math.floor(Math.random() * this.randomNames.length)];
        const randomAvatar = this.avatars[Math.floor(Math.random() * this.avatars.length)];
        const randomBonus = Math.random() < 0.5 ? 'vie' : 'rapidite';
        const dices = ['d4', 'd6'];
        const randomAttaqueDice = dices[Math.floor(Math.random() * 2)];
        const randomDefenseDice = randomAttaqueDice === 'd4' ? 'd6' : 'd4';

        this.characterForm.patchValue({
            name: randomName,
            avatar: randomAvatar,
            bonusBase: randomBonus,
            attaqueDice: randomAttaqueDice,
            defenseDice: randomDefenseDice
        });
    }
    constructor(private fb: FormBuilder) {
        this.characterForm = this.fb.group({
            name: ['', Validators.required],
            avatar: ['', Validators.required],
            bonusBase: ['', Validators.required],
            attaqueDice: ['', Validators.required],
            defenseDice: ['', Validators.required]
        }, { validators: this.diceValidator });
    }

    ngOnInit(): void {
        // Écouter les changements pour mettre à jour l'aperçu
        this.characterForm.valueChanges.subscribe(() => {
            this.updateDiceOptions();
        });

    }

    /*
     Validateur personnalisé pour s'assurer que les dés sont différents
     */
    diceValidator(group: FormGroup): { [key: string]: any } | null {
        const attaqueDice = group.get('attaqueDice')?.value;
        const defenseDice = group.get('defenseDice')?.value;

        if (attaqueDice && defenseDice && attaqueDice === defenseDice) {
            return { sameDice: true };
        }
        return null;
    }

    /**
     * Met à jour automatiquement le dé de défense si le même dé est sélectionné
     */
    updateDiceOptions(): void {
        const attaqueDice = this.characterForm.get('attaqueDice')?.value;
        const defenseDice = this.characterForm.get('defenseDice')?.value;

        // Si les deux dés sont identiques, changer automatiquement le dé de défense
        if (attaqueDice && defenseDice && attaqueDice === defenseDice) {
            const newDefenseDice = attaqueDice === 'd4' ? 'd6' : 'd4';
            this.characterForm.patchValue({ defenseDice: newDefenseDice }, { emitEvent: false });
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
        const base = 4;
        const attaqueDice = this.characterForm.get('attaqueDice')?.value;

        if (attaqueDice === 'd4') {
            return `${base} + D4 (${base}-${base + 4})`;
        } else if (attaqueDice === 'd6') {
            return `${base} + D6 (${base}-${base + 6})`;
        }

        return base.toString();
    }

    /**
     * Calcule la valeur de Défense
     */
    calculateDefense(): string {
        const base = 4;
        const defenseDice = this.characterForm.get('defenseDice')?.value;

        if (defenseDice === 'd4') {
            return `${base} + D4 (${base}-${base + 4})`;
        } else if (defenseDice === 'd6') {
            return `${base} + D6 (${base}-${base + 6})`;
        }

        return base.toString();

    }
} 