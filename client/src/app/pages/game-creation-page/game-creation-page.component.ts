import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
    BASE_ATTACK, BASE_DEFENSE,
    BASE_HEALTH, BASE_SPEED,
    BONUS_HEALTH,
    BONUS_SPEED,
    BONUS_STAT_INCREASE,
    BonusOption,
    DICE_D4, DICE_D6,
    DiceOption,
    DiceType, MAX_NAME_LENGTH,
    MIN_NAME_LENGTH,
    RANDOM_THRESHOLD,
} from '@app/constants/game-creation-page.constants';
import { EditBoardService } from '@app/services/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { getSizeLabel } from '@app/utils';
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
    private readonly fb = inject(FormBuilder);
    private readonly gameService = inject(GameService);
    private readonly editService = inject(EditBoardService);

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

    readonly getSizeLabel = getSizeLabel;

    readonly characterForm = signal<FormGroup>(
        this.fb.group({
            name: ['', Validators.compose([Validators.required, Validators.minLength(MIN_NAME_LENGTH), Validators.maxLength(MAX_NAME_LENGTH),
            Validators.pattern('^[a-zA-ZÀ-ÿ0-9_-]+$')])],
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
    }

    ngOnInit(): void {
        this.loadGames();
        this.editService.boardId = undefined;
        sessionStorage.clear();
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
            this._createdCharacter.set(character);
        }
    }

    generateRandomCharacter(): void {
        const randomName = this.randomNames[Math.floor(Math.random() * this.randomNames.length)];
        const randomAvatar = this.avatars[Math.floor(Math.random() * this.avatars.length)];
        const randomBonus = Math.random() < RANDOM_THRESHOLD ? BonusOption.HEALTH : BonusOption.SPEED;
        const randomAttackDice = [DiceOption.D4, DiceOption.D6][Math.floor(Math.random() * 2)];
        const randomDefenseDice = randomAttackDice === DiceOption.D4 ? DiceOption.D6 : DiceOption.D4;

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

    updateDice(dice: DiceType): void {
        const form = this.characterForm();
        const defenseDice = form.get(DiceType.DEFENSE)?.value;
        const attackDice = form.get(DiceType.ATTACK)?.value;
        const oldDice = dice === DiceType.ATTACK ? attackDice : defenseDice;

        if (!oldDice) {
            return;
        }

        const newDice = oldDice === DiceOption.D4 ? DiceOption.D6 : DiceOption.D4;
        form.patchValue({ [dice === DiceType.ATTACK ? DiceType.DEFENSE : DiceType.ATTACK]: newDice },
            { emitEvent: false });
    }

    calculateStat(statType: string): string {
        const bonusBase = this.characterForm().get('bonusBase')?.value;
        const baseValue = statType === BonusOption.HEALTH ? BASE_HEALTH : BASE_SPEED;
        return bonusBase === statType ? (baseValue + BONUS_STAT_INCREASE).toString() : baseValue.toString();
    }

    calculateDiceStat(dice: string): string {
        const base = dice === DiceType.ATTACK ? BASE_ATTACK : BASE_DEFENSE;
        const oldDice = this.characterForm().get(dice)?.value;

        if (oldDice === DiceOption.D4) {
            return `${base} + D4 (${base}-${base + DICE_D4})`;
        } else if (oldDice === DiceOption.D6) {
            return `${base} + D6 (${base}-${base + DICE_D6})`;
        }
        return base.toString();
    }
} 
