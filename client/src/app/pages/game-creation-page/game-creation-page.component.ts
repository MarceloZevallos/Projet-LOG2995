import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
    BASE_ATTACK,
    BASE_DEFENSE,
    BASE_HEALTH,
    BASE_SPEED,
    BONUS_HEALTH,
    BONUS_SPEED,
    BONUS_STAT_INCREASE,
    BonusOption,
    DICE_D4,
    DICE_D6,
    DiceOption,
    DiceType,
    MAX_NAME_LENGTH,
    RANDOM_THRESHOLD,
} from '@app/constant';
import { GameService } from '@app/services/game/game.service';
import { Character } from '@common/character';
import { Game } from '@common/game';


@Component({
    selector: 'app-game-creation-page',
    templateUrl: './game-creation-page.component.html',
    styleUrls: ['./game-creation-page.component.scss'],
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, RouterLink],
})
export class GameCreationPageComponent implements OnInit {
    constructor(private fb: FormBuilder, private readonly gameService: GameService) {
        this._characterForm = this.fb.group({
            name: ['', Validators.compose([Validators.required, Validators.maxLength(MAX_NAME_LENGTH),
            Validators.pattern('^[a-zA-ZÀ-ÿ0-9]+(-[a-zA-ZÀ-ÿ0-9]+)*$')])],
            avatar: ['', Validators.required],
            bonusBase: ['', Validators.required],
            attackDice: ['', Validators.required],
            defenseDice: ['', Validators.required],
        });
    }

    ngOnInit(): void {
        this._characterForm.get(DiceType.ATTACK)?.valueChanges.subscribe(() => {
            this.updateDice(DiceType.ATTACK);
        });
        this._characterForm.get(DiceType.DEFENSE)?.valueChanges.subscribe(() => {
            this.updateDice(DiceType.DEFENSE);
        });
        this.loadGames();
    }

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
                this._gameList = games || [];
            },
            error: () => {
                return;
            },
        });
    }

    createGrid(game: Game): number[] {
        return Array.from({ length: game.size * game.size }, (_, i) => i);
    }

    createCharacter(): void {

        if (this._characterForm.valid) {
            const formData = this._characterForm.value;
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
            this._createdCharacter = character;
        }

    };

    generateRandomCharacter(): void {
        const randomName = this.randomNames[Math.floor(Math.random() * this.randomNames.length)];
        const randomAvatar = this.avatars[Math.floor(Math.random() * this.avatars.length)];
        const randomBonus = Math.random() < RANDOM_THRESHOLD ? BonusOption.HEALTH : BonusOption.SPEED;
        const randomAttackDice = [DiceOption.D4, DiceOption.D6][Math.floor(Math.random() * 2)];
        const randomDefenseDice = randomAttackDice === DiceOption.D4 ? DiceOption.D6 : DiceOption.D4;

        this._characterForm.patchValue({
            name: randomName,
            avatar: randomAvatar,
            bonusBase: randomBonus,
            attackDice: randomAttackDice,
            defenseDice: randomDefenseDice,
        });
    }
    createGameCreationForm(): void {
        this._showCreateCharacterForm = true;
        this._showGameList = false;
    }
    closeGameCreationForm(): void {
        this._showCreateCharacterForm = false;
        this._showGameList = true;
    }

    updateDice(d: DiceType): void {
        const defenseDice = this._characterForm.get(DiceType.DEFENSE)?.value;
        const attackDice = this._characterForm.get(DiceType.ATTACK)?.value;
        const oldDice = d === DiceType.ATTACK ? attackDice : defenseDice;
        if (!oldDice) {
            return;
        }
        const newDice = oldDice === DiceOption.D4 ? DiceOption.D6 : DiceOption.D4;
        this._characterForm.patchValue({ [d === DiceType.ATTACK ? DiceType.DEFENSE : DiceType.ATTACK]: newDice }, { emitEvent: false });
    }

    calculateStat(statType: string): string {
        const bonusBase = this._characterForm.get('bonusBase')?.value;
        const baseValue = statType === BonusOption.HEALTH ? BASE_HEALTH : BASE_SPEED;
        return bonusBase === statType ? (baseValue + BONUS_STAT_INCREASE).toString() : baseValue.toString();
    }

    calculateDiceStat(d: string): string {
        const base = d === DiceType.ATTACK ? BASE_ATTACK : BASE_DEFENSE;
        const oldDice = this._characterForm.get(d)?.value;

        if (oldDice === DiceOption.D4) {
            return `${base} + D4 (${base}-${base + DICE_D4})`;
        } else if (oldDice === DiceOption.D6) {
            return `${base} + D6 (${base}-${base + DICE_D6})`;
        }
        return base.toString();
    }

    get showCreateCharacterForm(): boolean {
        return this._showCreateCharacterForm;
    }
    get showGameList(): boolean {
        return this._showGameList;
    }
    get createdCharacter(): Character | null {
        //not used for now
        return this._createdCharacter;
    }
    get gameList(): Game[] {
        return this._gameList;
    }

    get characterForm(): FormGroup {
        return this._characterForm;
    }

    private _characterForm: FormGroup;
    private _showCreateCharacterForm: boolean = false;
    private _showGameList: boolean = true;
    private _createdCharacter: Character | null = null;
    private _gameList: Game[] = [];
} 