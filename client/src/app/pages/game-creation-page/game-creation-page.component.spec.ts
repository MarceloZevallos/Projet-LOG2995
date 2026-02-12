import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import {
    BASE_ATTACK, BASE_DEFENSE,
    BASE_HEALTH, BASE_SPEED,
    BONUS_HEALTH,
    BONUS_SPEED,
    BonusOption,
    DICE_D4, DICE_D6,
    DiceOption,
    DiceType, MAX_NAME_LENGTH,
} from '@app/constants/game-creation-page.constants';
import { GameService } from '@app/services/game/game.service';
import { Character } from '@common/character';
import { Game } from '@common/game';
import { of, throwError } from 'rxjs';
import { GameCreationPageComponent } from './game-creation-page.component';

describe('GameCreationPageComponent', () => {
    let component: GameCreationPageComponent;
    let fixture: ComponentFixture<GameCreationPageComponent>;
    let gameServiceSpy: jasmine.SpyObj<GameService>;

    const HALF_RANDOM = Number('0.5');
    const SIX_TENTHS_RANDOM = Number('0.6');
    const SMALL_GRID_SIZE = Number('3');

    const mockGames: Game[] = [
        {
            name: 'Test Game 1',
            description: 'Description 1',
            size: 10,
            mode: 1,
            grid: [],
            listIndex: 0,
            isHidden: false,
            lastModified: new Date(),
            objects: { spawn: [] },
            previewImage: '',
        },
        {
            name: 'Test Game 2',
            description: 'Description 2',
            size: 15,
            mode: 2,
            grid: [],
            listIndex: 1,
            isHidden: true,
            lastModified: new Date(),
            objects: { spawn: [] },
            previewImage: '',
        },
    ];

    beforeEach(async () => {
        const spy = jasmine.createSpyObj('GameService', ['getVisibleGames']);

        await TestBed.configureTestingModule({
            imports: [GameCreationPageComponent, ReactiveFormsModule],
            providers: [
                { provide: GameService, useValue: spy },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(GameCreationPageComponent);
        component = fixture.componentInstance;
        gameServiceSpy = TestBed.inject(GameService) as jasmine.SpyObj<GameService>;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('Form Initialization', () => {
        it('should initialize the character form with correct validators', () => {
            expect(component.characterForm()).toBeDefined();
            expect(component.characterForm().get('name')).toBeDefined();
            expect(component.characterForm().get('avatar')).toBeDefined();
            expect(component.characterForm().get('bonusBase')).toBeDefined();
            expect(component.characterForm().get('attackDice')).toBeDefined();
            expect(component.characterForm().get('defenseDice')).toBeDefined();
        });

        it('should have required validator on name field', () => {
            const nameControl = component.characterForm().get('name');
            nameControl?.setValue('');
            expect(nameControl?.valid).toBeFalsy();
            expect(nameControl?.errors?.required).toBeTruthy();
        });

        it('should have maxLength validator on name field', () => {
            const nameControl = component.characterForm().get('name');
            const longName = 'a'.repeat(MAX_NAME_LENGTH + 1);
            nameControl?.setValue(longName);
            expect(nameControl?.valid).toBeFalsy();
            expect(nameControl?.errors?.maxlength).toBeTruthy();
        });

        it('should have pattern validator on name field', () => {
            const nameControl = component.characterForm().get('name');
            nameControl?.setValue('invalid-name!');
            expect(nameControl?.valid).toBeFalsy();
            expect(nameControl?.errors?.pattern).toBeTruthy();
        });
    });

    describe('ngOnInit', () => {
        it('should subscribe to attackDice value changes and call updateDice', () => {
            spyOn(component, 'updateDice');
            component.characterForm().get('attackDice')?.setValue(DiceOption.D4);
            expect(component.updateDice).toHaveBeenCalledWith(DiceType.ATTACK);
        });

        it('should subscribe to defenseDice value changes and call updateDice', () => {
            spyOn(component, 'updateDice');
            component.characterForm().get('defenseDice')?.setValue(DiceOption.D6);
            expect(component.updateDice).toHaveBeenCalledWith(DiceType.DEFENSE);
        });

        it('should call loadGames on init', () => {
            spyOn(component, 'loadGames');
            component.ngOnInit();
            expect(component.loadGames).toHaveBeenCalled();
        });
    });

    describe('loadGames', () => {
        it('should load visible games successfully', () => {
            const visibleGames = mockGames.filter(game => !game.isHidden);
            gameServiceSpy.getVisibleGames.and.returnValue(of(visibleGames));
            component.loadGames();
            expect(component.gameList()).toEqual(visibleGames);
        });

        it('should handle error when loading games', () => {
            gameServiceSpy.getVisibleGames.and.returnValue(throwError(() => new Error('Error')));
            spyOn(console, 'error');
            component.loadGames();
            expect(component.gameList()).toEqual([]);
        });
    });

    describe('createCharacter', () => {
        it('should create character when form is valid with health bonus', () => {
            component.characterForm().setValue({
                name: 'Test-Character',
                avatar: 'test-avatar.png',
                bonusBase: BonusOption.HEALTH,
                attackDice: DiceOption.D4,
                defenseDice: DiceOption.D6,
            });

            component.createCharacter();

            const expectedCharacter: Character = {
                name: 'Test-Character',
                avatar: 'test-avatar.png',
                health: BONUS_HEALTH,
                speed: BASE_SPEED,
                attack: {
                    base: BASE_ATTACK,
                    dice: DiceOption.D4,
                },
                defense: {
                    base: BASE_DEFENSE,
                    dice: DiceOption.D6,
                },
            };

            expect(component.createdCharacter()).toEqual(expectedCharacter);
        });

        it('should create character when form is valid with speed bonus', () => {
            component.characterForm().setValue({
                name: 'Test-Character-Speed',
                avatar: 'test-avatar2.png',
                bonusBase: BonusOption.SPEED,
                attackDice: DiceOption.D6,
                defenseDice: DiceOption.D4,
            });

            component.createCharacter();

            const expectedCharacter: Character = {
                name: 'Test-Character-Speed',
                avatar: 'test-avatar2.png',
                health: BASE_HEALTH,
                speed: BONUS_SPEED,
                attack: {
                    base: BASE_ATTACK,
                    dice: DiceOption.D6,
                },
                defense: {
                    base: BASE_DEFENSE,
                    dice: DiceOption.D4,
                },
            };

            expect(component.createdCharacter()).toEqual(expectedCharacter);
        });

        it('should not create character when form is invalid', () => {
            component.characterForm().setValue({
                name: '',
                avatar: '',
                bonusBase: '',
                attackDice: '',
                defenseDice: '',
            });

            component.createCharacter();

            expect(component.createdCharacter()).toBeNull();
        });
    });

    describe('generateRandomCharacter', () => {
        it('should set random values in the form', () => {
            spyOn(Math, 'random').and.returnValues(0, 0, 0, 0, 0);

            component.generateRandomCharacter();

            expect(component.characterForm().get('name')?.value).toBe(component.randomNames[0]);
            expect(component.characterForm().get('avatar')?.value).toBe(component.avatars[0]);
            expect(component.characterForm().get('bonusBase')?.value).toBe(BonusOption.HEALTH);
            expect(component.characterForm().get('attackDice')?.value).toBe(DiceOption.D4);
            expect(component.characterForm().get('defenseDice')?.value).toBe(DiceOption.D6);
        });

        it('should set random values with different random values', () => {
            spyOn(Math, 'random').and.returnValues(HALF_RANDOM, HALF_RANDOM, SIX_TENTHS_RANDOM, HALF_RANDOM, HALF_RANDOM);

            component.generateRandomCharacter();

            expect(component.characterForm().get('name')?.value).toBe(component.randomNames[6]);
            expect(component.characterForm().get('avatar')?.value).toBe(component.avatars[6]);
            expect(component.characterForm().get('bonusBase')?.value).toBe(BonusOption.SPEED);
            expect(component.characterForm().get('attackDice')?.value).toBe(DiceOption.D6);
            expect(component.characterForm().get('defenseDice')?.value).toBe(DiceOption.D4);
        });
    });

    describe('updateDice', () => {
        it('should update defense dice when attack dice changes to D4', () => {
            component.characterForm().patchValue({ attackDice: DiceOption.D4 });
            component.updateDice(DiceType.ATTACK);
            expect(component.characterForm().get('defenseDice')?.value).toBe(DiceOption.D6);
        });

        it('should update attack dice when defense dice changes to D6', () => {
            component.characterForm().patchValue({ defenseDice: DiceOption.D6 });
            component.updateDice(DiceType.DEFENSE);
            expect(component.characterForm().get('attackDice')?.value).toBe(DiceOption.D4);
        });

        it('should not update if dice value is not set', () => {
            component.characterForm().patchValue({ attackDice: '' });
            component.updateDice(DiceType.ATTACK);
            expect(component.characterForm().get('defenseDice')?.value).toBe('');
        });
    });

    describe('calculateStat', () => {
        it('should return bonus health when bonusBase is health', () => {
            component.characterForm().patchValue({ bonusBase: BonusOption.HEALTH });
            expect(component.calculateStat(BonusOption.HEALTH)).toBe((BASE_HEALTH + 2).toString());
        });

        it('should return base speed when bonusBase is health', () => {
            component.characterForm().patchValue({ bonusBase: BonusOption.HEALTH });
            expect(component.calculateStat(BonusOption.SPEED)).toBe(BASE_SPEED.toString());
        });

        it('should return bonus speed when bonusBase is speed', () => {
            component.characterForm().patchValue({ bonusBase: BonusOption.SPEED });
            expect(component.calculateStat(BonusOption.SPEED)).toBe((BASE_SPEED + 2).toString());
        });

        it('should return base health when bonusBase is speed', () => {
            component.characterForm().patchValue({ bonusBase: BonusOption.SPEED });
            expect(component.calculateStat(BonusOption.HEALTH)).toBe(BASE_HEALTH.toString());
        });
    });

    describe('calculateDiceStat', () => {
        it('should return correct stat for attack D4', () => {
            component.characterForm().patchValue({ attackDice: DiceOption.D4 });
            expect(component.calculateDiceStat(DiceType.ATTACK)).toBe(`${BASE_ATTACK} + D4 (${BASE_ATTACK}-${BASE_ATTACK + DICE_D4})`);
        });

        it('should return correct stat for defense D6', () => {
            component.characterForm().patchValue({ defenseDice: DiceOption.D6 });
            expect(component.calculateDiceStat(DiceType.DEFENSE)).toBe(`${BASE_DEFENSE} + D6 (${BASE_DEFENSE}-${BASE_DEFENSE + DICE_D6})`);
        });

        it('should return base value when dice is not set', () => {
            component.characterForm().patchValue({ attackDice: '' });
            expect(component.calculateDiceStat(DiceType.ATTACK)).toBe(BASE_ATTACK.toString());
        });
    });

    describe('createGrid', () => {
        it('should create array of indices for given game size', () => {
            const game: Game = { ...mockGames[0], size: SMALL_GRID_SIZE };
            const grid = component.createGrid(game);
            const expectedIndices = Array.from({ length: game.size * game.size }, (_, index) => index);
            expect(grid).toEqual(expectedIndices);
        });
    });

    describe('Form toggling methods', () => {
        it('createGameCreationForm should show form and hide list', () => {
            const mockGame: Game = mockGames[0];
            component.createGameCreationForm(mockGame);
            expect(component.showCreateCharacterForm()).toBeTruthy();
            expect(component.showGameList()).toBeFalsy();
        });

        it('closeGameCreationForm should hide form and show list', () => {
            component.closeGameCreationForm();
            expect(component.showCreateCharacterForm()).toBeFalsy();
            expect(component.showGameList()).toBeTruthy();
        });
    });

    describe('Getters', () => {
        it('should return correct show flags', () => {
            expect(component.showCreateCharacterForm()).toBeFalsy();
            expect(component.showGameList()).toBeTruthy();
        });

        it('should return character form', () => {
            expect(component.characterForm()).toBeDefined();
        });

        it('should return game list', () => {
            expect(component.gameList()).toEqual([]);
        });

        it('should return created character', () => {
            expect(component.createdCharacter()).toBeNull();
        });
    });
});