import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';

const RANDOM_THRESHOLD = 0.5;
const BASE_ATTACK = 4;
const BASE_DEFENSE = 4;
const DICE_D4 = 4;
const DICE_D6 = 6;
const BASE_HEALTH = 6;
const BASE_SPEED = 6;
const BONUS_STAT_INCREASE = 2;
const BONUS_HEALTH = BASE_HEALTH + BONUS_STAT_INCREASE;
const BONUS_SPEED = BASE_SPEED + BONUS_STAT_INCREASE;
const MAX_NAME_LENGTH = 32;

enum BonusOption {
    HEALTH = 'health',
    SPEED = 'speed',
}
enum DiceOption {
    D4 = 'd4',
    D6 = 'd6',
}
enum DiceType {
    ATTACK = 'attackDice',
    DEFENSE = 'defenseDice',
}

interface Character {
    name: string;
    avatar: string;
    health: number;
    speed: number;
    attack: {
        base: number;
        dice: DiceOption;
    };
    defense: {
        base: number;
        dice: DiceOption;
    };
}

@Component({
    selector: 'app-game-creation-page',
    templateUrl: './game-creation-page.component.html',
    styleUrls: ['./game-creation-page.component.scss'],
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, RouterLink],
})
export class GameCreationPageComponent implements OnInit {
    constructor(private fb: FormBuilder, private readonly gameService: GameService) {
        this.characterForm = this.fb.group({
            name: ['', Validators.compose([Validators.required, Validators.maxLength(MAX_NAME_LENGTH),
            Validators.pattern('^[a-zA-ZÀ-ÿ0-9]+(-[a-zA-ZÀ-ÿ0-9]+)*$')])],
            avatar: ['', Validators.required],
            bonusBase: ['', Validators.required],
            attackDice: ['', Validators.required],
            defenseDice: ['', Validators.required],
        });
    }

    ngOnInit(): void {
        this.characterForm.get(DiceType.ATTACK)?.valueChanges.subscribe(() => {
            this.updateDice(DiceType.ATTACK);
        });
        this.characterForm.get(DiceType.DEFENSE)?.valueChanges.subscribe(() => {
            this.updateDice(DiceType.DEFENSE);
        });
        this.loadGames();
    }
    characterForm!: FormGroup;

    showCreateCharacterForm: boolean = false;
    showGameList: boolean = true;
    createdCharacter: Character | null = null;
    gameList: Game[] = [];
    dices: DiceOption[] = [DiceOption.D4, DiceOption.D6];
    bonusOptions: BonusOption[] = [BonusOption.HEALTH, BonusOption.SPEED];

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

    loadGames(): void {
        this.gameService.getVisibleGames().subscribe({
            next: (games) => {
                this.gameList = games || [];
            },
            error: () => {
                return;
            },
        });
    }

    createGrid(game: Game): number[] {
        const gridArray = [];
        for (let i = 0; i < game.size * game.size; i++) {
            gridArray.push(i);
        }
        return gridArray;
    }

    createCharacter(): void {

        if (this.characterForm.valid) {
            const formData = this.characterForm.value;
            const character = {
                name: formData.name,
                avatar: formData.avatar,
                health: formData.bonusBase === BonusOption.HEALTH ? BONUS_HEALTH : BASE_HEALTH,
                speed: formData.bonusBase === BonusOption.SPEED ? BONUS_SPEED : BASE_SPEED,
                attack: {
                    base: BASE_ATTACK,
                    dice: formData.attackDice,
                },
                defense: {
                    base: BASE_DEFENSE,
                    dice: formData.defenseDice,
                },
            };
            this.createdCharacter = character;
        }

    };

    generateRandomCharacter(): void {
        const randomName = this.randomNames[Math.floor(Math.random() * this.randomNames.length)];
        const randomAvatar = this.avatars[Math.floor(Math.random() * this.avatars.length)];
        const randomBonus = Math.random() < RANDOM_THRESHOLD ? this.bonusOptions[0] : this.bonusOptions[1];
        const randomAttackDice = this.dices[Math.floor(Math.random() * this.dices.length)];
        const randomDefenseDice = randomAttackDice === DiceOption.D4 ? DiceOption.D6 : DiceOption.D4;

        this.characterForm.patchValue({
            name: randomName,
            avatar: randomAvatar,
            bonusBase: randomBonus,
            attackDice: randomAttackDice,
            defenseDice: randomDefenseDice,
        });
    }
    createGameCreationForm(): void {
        this.showCreateCharacterForm = true;
        this.showGameList = false;
    }
    closeGameCreationForm(): void {
        this.showCreateCharacterForm = false;
        this.showGameList = true;
    }

    updateDice(d: DiceType): void {
        const defenseDice = this.characterForm.get(DiceType.DEFENSE)?.value;
        const attackDice = this.characterForm.get(DiceType.ATTACK)?.value;
        const oldDice = d === DiceType.ATTACK ? attackDice : defenseDice;
        if (!oldDice) {
            return;
        }
        const newDice = oldDice === DiceOption.D4 ? DiceOption.D6 : DiceOption.D4;
        this.characterForm.patchValue({ [d === DiceType.ATTACK ? DiceType.DEFENSE : DiceType.ATTACK]: newDice }, { emitEvent: false });
    }

    calculateStat(statType: string): string {
        const bonusBase = this.characterForm.get('bonusBase')?.value;
        const baseValue = statType === BonusOption.HEALTH ? BASE_HEALTH : BASE_SPEED;
        return bonusBase === statType ? (baseValue + BONUS_STAT_INCREASE).toString() : baseValue.toString();
    }

    calculateDiceStat(d: string): string {
        const base = d === DiceType.ATTACK ? BASE_ATTACK : BASE_DEFENSE;
        const oldDice = this.characterForm.get(d)?.value;

        if (oldDice === DiceOption.D4) {
            return `${base} + D4 (${base}-${base + DICE_D4})`;
        } else if (oldDice === DiceOption.D6) {
            return `${base} + D6 (${base}-${base + DICE_D6})`;
        }
        return base.toString();
    }
} 