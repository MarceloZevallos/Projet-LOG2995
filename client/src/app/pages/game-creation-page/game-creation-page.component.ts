import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Constants, DiceType } from '@app/constant';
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
export class GameCreationPageComponent {
    private readonly fb = inject(FormBuilder);
    private readonly gameService = inject(GameService);

    private readonly _showCreateCharacterForm = signal(false);
    private readonly _showGameList = signal(true);
    private readonly _createdCharacter = signal<Character | null>(null);
    private readonly _gameList = signal<Game[]>([]);
    private readonly _selectedGame = signal<Game | null>(null);

    readonly showCreateCharacterForm = computed(() => this._showCreateCharacterForm());
    readonly showGameList = computed(() => this._showGameList());
    readonly createdCharacter = computed(() => this._createdCharacter());
    readonly gameList = computed(() => this._gameList());
    readonly selectedGame = computed(() => this._selectedGame());

    readonly characterForm = signal<FormGroup>(
        this.fb.group({
            name: ['', Validators.compose([Validators.required, Validators.maxLength(Constants.MAX_NAME_LENGTH),
            Validators.pattern('^[a-zA-ZÀ-ÿ0-9]+(-[a-zA-ZÀ-ÿ0-9]+)*$')])],
            avatar: ['', Validators.required],
            bonusBase: ['', Validators.required],
            attackDice: ['', Validators.required],
            defenseDice: ['', Validators.required],
        }),
    );

    readonly avatars: string[] = [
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

    readonly randomNames: string[] = [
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

    constructor() {
        const form = this.characterForm();
        form.get(DiceType.ATTACK)?.valueChanges.subscribe(() => {
            this.updateDice(DiceType.ATTACK);
        });
        form.get(DiceType.DEFENSE)?.valueChanges.subscribe(() => {
            this.updateDice(DiceType.DEFENSE);
        });

        effect(() => {
            this.loadGames();
        });
    }

    loadGames(): void {
        this.gameService.getVisibleGames().subscribe({
            next: (games) => {
                this._gameList.set(games || []);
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
        const form = this.characterForm();
        if (form.valid) {
            const formData = form.value;
            const character: Character = {
                name: formData.name,
                avatar: formData.avatar,
                health: formData.bonusBase === Constants.BonusOption.HEALTH ? Constants.BONUS_HEALTH : Constants.BASE_HEALTH,
                speed: formData.bonusBase === Constants.BonusOption.SPEED ? Constants.BONUS_SPEED : Constants.BASE_SPEED,
                attack: {
                    base: Constants.BASE_ATTACK,
                    dice: formData.attackDice,
                },
                defense: {
                    base: Constants.BASE_DEFENSE,
                    dice: formData.defenseDice,
                },
            };
            this._createdCharacter.set(character);
        }
    }

    generateRandomCharacter(): void {
        const randomName = this.randomNames[Math.floor(Math.random() * this.randomNames.length)];
        const randomAvatar = this.avatars[Math.floor(Math.random() * this.avatars.length)];
        const randomBonus = Math.random() < Constants.RANDOM_THRESHOLD ? Constants.BonusOption.HEALTH : Constants.BonusOption.SPEED;
        const randomAttackDice = [Constants.DiceOption.D4, Constants.DiceOption.D6][Math.floor(Math.random() * 2)];
        const randomDefenseDice = randomAttackDice === Constants.DiceOption.D4 ? Constants.DiceOption.D6 : Constants.DiceOption.D4;

        this.characterForm().patchValue({
            name: randomName,
            avatar: randomAvatar,
            bonusBase: randomBonus,
            attackDice: randomAttackDice,
            defenseDice: randomDefenseDice,
        });
    }

    createGameCreationForm(game: Game): void {
        this._showCreateCharacterForm.set(true);
        this._showGameList.set(false);
        this._selectedGame.set(game);
    }

    closeGameCreationForm(): void {
        this._showCreateCharacterForm.set(false);
        this._showGameList.set(true);
        this._selectedGame.set(null);
    }

    updateDice(d: DiceType): void {
        const form = this.characterForm();
        const defenseDice = form.get(DiceType.DEFENSE)?.value;
        const attackDice = form.get(DiceType.ATTACK)?.value;
        const oldDice = d === DiceType.ATTACK ? attackDice : defenseDice;

        if (!oldDice) {
            return;
        }

        const newDice = oldDice === Constants.DiceOption.D4 ? Constants.DiceOption.D6 : Constants.DiceOption.D4;
        form.patchValue({ [d === DiceType.ATTACK ? DiceType.DEFENSE : DiceType.ATTACK]: newDice },
            { emitEvent: false });
    }

    calculateStat(statType: string): string {
        const bonusBase = this.characterForm().get('bonusBase')?.value;
        const baseValue = statType === Constants.BonusOption.HEALTH ? Constants.BASE_HEALTH : Constants.BASE_SPEED;
        return bonusBase === statType ? (baseValue + Constants.BONUS_STAT_INCREASE).toString() : baseValue.toString();
    }

    calculateDiceStat(d: string): string {
        const base = d === DiceType.ATTACK ? Constants.BASE_ATTACK : Constants.BASE_DEFENSE;
        const oldDice = this.characterForm().get(d)?.value;

        if (oldDice === Constants.DiceOption.D4) {
            return `${base} + D4 (${base}-${base + Constants.DICE_D4})`;
        } else if (oldDice === Constants.DiceOption.D6) {
            return `${base} + D6 (${base}-${base + Constants.DICE_D6})`;
        }
        return base.toString();
    }
} 