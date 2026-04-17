import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ModeId } from '@app/constants/board.constants';
import {
    BASE_ATTACK,
    BASE_DEFENSE,
    BASE_HEALTH,
    BASE_SPEED,
    BONUS_HEALTH,
    BONUS_SPEED,
    BonusOption,
    DiceOption,
    MAX_NAME_LENGTH,
    MIN_NAME_LENGTH,
} from '@app/constants/game-creation-page.constants';
import { WaitingState } from '@app/pages/waiting-page/waiting-page.helpers';
import { getJoinableGameMaxPlayers } from '@common/joinable-game.utils';
import { Character } from '@common/character';
import { JoinableGame, JoinableGameAvatarState } from '@common/joinable-game';
import { GameMode } from '@common/party';

const RANDOM_BONUS_THRESHOLD = 0.5;
const RANDOM_DICE_OPTIONS = [DiceOption.D4, DiceOption.D6] as const;

export interface CharacterCreationFormValue {
    name: string;
    avatar: string;
    bonusBase: BonusOption;
    attackDice: DiceOption;
    defenseDice: DiceOption;
}

export type RandomCharacterFormValue = CharacterCreationFormValue;

interface RandomCharacterSelectionParams {
    allAvatars: string[];
    availableAvatars: string[];
    isJoinMode: boolean;
    randomNames: string[];
}

export interface CharacterCreationWaitingStateParams {
    character: Character;
    joinableGame: JoinableGame;
    organizer: boolean;
    userId: string;
}

export type CharacterCreationWaitingState = WaitingState & { organizer: boolean };

export function trimmedRequiredValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
        const value = control.value;
        if (typeof value !== 'string') {
            return Validators.required(control);
        }

        return value.trim().length > 0 ? null : { required: true };
    };
}

export function buildRandomCharacterFormValue(params: RandomCharacterSelectionParams): RandomCharacterFormValue | null {
    const avatarPool = params.isJoinMode
        ? params.availableAvatars
        : (params.availableAvatars.length ? params.availableAvatars : params.allAvatars);
    if (!avatarPool.length || !params.randomNames.length) {
        return null;
    }

    const randomName = params.randomNames[Math.floor(Math.random() * params.randomNames.length)];
    const randomAvatar = avatarPool[Math.floor(Math.random() * avatarPool.length)];
    const randomBonus = Math.random() < RANDOM_BONUS_THRESHOLD ? BonusOption.Health : BonusOption.Speed;
    const randomAttackDice = RANDOM_DICE_OPTIONS[Math.floor(Math.random() * RANDOM_DICE_OPTIONS.length)];
    const randomDefenseDice = randomAttackDice === DiceOption.D4 ? DiceOption.D6 : DiceOption.D4;

    return {
        name: randomName,
        avatar: randomAvatar,
        bonusBase: randomBonus,
        attackDice: randomAttackDice,
        defenseDice: randomDefenseDice,
    };
}

export function getAvailableAvatars(
    allAvatars: string[],
    avatarState: JoinableGameAvatarState,
    selectedAvatar: string,
): string[] {
    const selectedAvatars = avatarState.selectedAvatars ?? [];
    const reservedAvatars = avatarState.reservedAvatars ?? [];

    const selectedAvatarValues = selectedAvatars
        .map((selection: { avatar?: string }) => selection?.avatar)
        .filter((value): value is string => typeof value === 'string');

    const unavailableAvatars = new Set([
        ...selectedAvatarValues,
        ...reservedAvatars.map((reservation: { avatar: string }) => reservation.avatar),
    ]);
    const nextAvailableAvatars = allAvatars.filter((avatar) => !unavailableAvatars.has(avatar));

    if (selectedAvatar && !nextAvailableAvatars.includes(selectedAvatar)) {
        nextAvailableAvatars.push(selectedAvatar);
    }

    return nextAvailableAvatars;
}

export function buildCharacterFromFormValue(formValue: CharacterCreationFormValue): Character {
    return {
        name: formValue.name.trim(),
        avatar: formValue.avatar,
        health: formValue.bonusBase === BonusOption.Health ? BONUS_HEALTH : BASE_HEALTH,
        speed: formValue.bonusBase === BonusOption.Speed ? BONUS_SPEED : BASE_SPEED,
        attack: {
            base: BASE_ATTACK,
            dice: formValue.attackDice,
        },
        defense: {
            base: BASE_DEFENSE,
            dice: formValue.defenseDice,
        },
    };
}

export function buildCharacterCreationWaitingState(
    params: CharacterCreationWaitingStateParams,
): CharacterCreationWaitingState {
    return {
        lobbyId: params.joinableGame.roomId,
        userId: params.userId,
        gameId: params.joinableGame.game?._id,
        gameMode: params.joinableGame.game?.mode === ModeId.Ctf ? GameMode.Ctf : GameMode.Classic,
        maxPlayers: getJoinableGameMaxPlayers(params.joinableGame),
        gameSize: params.joinableGame.game?.size,
        character: params.character,
        name: params.character.name,
        avatar: params.character.avatar,
        organizer: params.organizer,
    };
}

export function getAvatarDisplayName(avatar: string): string {
    return avatar.split('/').pop()?.replace('.png', '') ?? 'Avatar';
}

export function getCharacterNameErrorMessage(control: AbstractControl | null): string | null {
    if (!control?.touched) {
        return null;
    }

    if (control.errors?.required) {
        return 'Le nom ne peut pas etre vide';
    }

    if (control.errors?.pattern) {
        return 'Seuls les chiffres, lettres et tirets sont permis dans ce champ';
    }

    if (control.errors?.minlength || control.errors?.maxlength) {
        return `Le nom doit contenir entre ${MIN_NAME_LENGTH} et ${MAX_NAME_LENGTH} caracteres`;
    }

    return null;
}

