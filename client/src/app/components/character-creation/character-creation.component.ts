import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  BASE_ATTACK,
  BASE_DEFENSE,
  BASE_HEALTH,
  BASE_SPEED,
  BONUS_STAT_INCREASE,
  BonusOption,
  DICE_D4,
  DICE_D6,
  DiceOption,
  DiceType,
  MAX_NAME_LENGTH,
  MIN_NAME_LENGTH,
} from '@app/constants/game-creation-page.constants';
import { APP_ROUTE_LINKS, AppRoutePath } from '@app/constants/navigation.constants';
import { persistWaitingState } from '@app/pages/waiting-page/waiting-page.helpers';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { generateUserId } from '@app/utils/user-id.util';
import { JoinableGameAvatarState } from '@common/joinable-game';
import { catchError, EMPTY, Observable, tap } from 'rxjs';
import { CharacterCreationFlowService } from './character-creation-flow.service';
import { CharacterCreationLobbyAvatarService } from './character-creation-lobby-avatar.service';
import {
  AVATARS,
  CharacterCreationErrorMessage,
  getCharacterCreationErrorMessage,
  RANDOM_NAMES,
} from './character-creation.constants';
import {
  buildCharacterCreationWaitingState,
  buildCharacterFromFormValue,
  buildRandomCharacterFormValue,
  CharacterCreationWaitingState,
  CharacterCreationWaitingStateParams,
  getAvailableAvatars,
  getAvatarDisplayName,
  getCharacterNameErrorMessage,
  trimmedRequiredValidator,
} from './character-creation.utils';

@Component({
  selector: 'app-character-creation',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './character-creation.component.html',
  styleUrl: './character-creation.component.scss',
})
export class CharacterCreationComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly animationPreloadService = inject(AnimationPreloadService);
  private readonly characterCreationFlowService = inject(CharacterCreationFlowService);
  private readonly characterCreationLobbyAvatarService = inject(CharacterCreationLobbyAvatarService);
  private readonly characterCreationService = inject(CharacterCreationService);
  private readonly notificationService = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly avatars = signal<string[]>(AVATARS);
  readonly availableAvatars = signal<string[]>([...AVATARS]);
  readonly joinUnavailableMessage = signal<string | null>(null);
  readonly bonusOption = BonusOption;
  readonly bonusSelection = signal<BonusOption>(this.bonusOption.Health);
  readonly diceType = DiceType;
  readonly diceSelectionD6 = signal<DiceType>(this.diceType.Attack);
  readonly maxNameLength = MAX_NAME_LENGTH;

  private selectedAvatar = '';

  readonly characterForm = signal<FormGroup>(
    this.fb.group({
      name: [
        '',
        Validators.compose([
          trimmedRequiredValidator(),
          Validators.minLength(MIN_NAME_LENGTH),
          Validators.maxLength(MAX_NAME_LENGTH),
          Validators.pattern('^[a-zA-Z\\u00C0-\\u00FF0-9_-]+$'),
        ]),
      ],
      lobbyId: [''],
      avatar: ['', Validators.required],
      bonusBase: ['', Validators.required],
      attackDice: ['', Validators.required],
      defenseDice: ['', Validators.required],
    }),
  );

  ngOnInit(): void {
    if (this.characterCreationService.previousPage === AppRoutePath.JoinGame && this.characterCreationService.joinableGame) {
      const joinableGame = this.characterCreationService.joinableGame;
      this.subscribeToAvatarUpdates();
      this.subscribeToJoinableGameUpdates(joinableGame._id);
      this.updateAvailableAvatars({
        selectedAvatars: joinableGame.selectedAvatars ?? [],
        reservedAvatars: joinableGame.reservedAvatars ?? [],
      });
      this.characterCreationLobbyAvatarService.initializeJoinSession(joinableGame);
      this.characterForm()
        .get('avatar')
        ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((newAvatar) => this.updateSelectedAvatar(newAvatar));

    }
    this.toggleBonus();
    this.toggleDice();
    this.watchDiceSelection();
  }

  isGameCreationMode(): boolean {
    return this.characterCreationService.previousPage === AppRoutePath.GameCreation;
  }

  getJoinableGameName(): string | undefined {
    return this.characterCreationService.joinableGame?.game?.name;
  }
  createCharacter(): void {
    const form = this.characterForm();
    if (!form.valid || this.joinUnavailableMessage()) {
      form.markAllAsTouched();
      if (!this.joinUnavailableMessage()) {
        this.notificationService.showError('Veuillez completer correctement le formulaire.');
      }
      return;
    }

    const character = buildCharacterFromFormValue(form.getRawValue());
    const selectedAvatar = this.readSelectedAvatar(form);
    if (!selectedAvatar) {
      return;
    }

    this.characterCreationFlowService
      .createCharacterFlow({ character, selectedAvatar })
      .pipe(
        tap((result) => {
          if (result.kind === 'join-unavailable') {
            this.joinUnavailableMessage.set(result.message);
            this.notificationService.showError(result.message);
            return;
          }

          this.joinUnavailableMessage.set(null);
          const waitingStateParams: CharacterCreationWaitingStateParams = {
            character,
            joinableGame: result.joinableGame,
            organizer: result.organizer,
            userId: generateUserId(),
          };
          const waitingState = buildCharacterCreationWaitingState(waitingStateParams);
          this.navigateToWaiting(waitingState);
        }),
        catchError((error) => this.handleCreationError(error)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  generateRandomCharacter(): void {
    const availableAvatars = this.availableAvatars();
    const isJoinMode = this.characterCreationService.previousPage === AppRoutePath.JoinGame;
    if (isJoinMode && availableAvatars.length === 0) {
      this.notificationService.showError(CharacterCreationErrorMessage.NoAvailableAvatar);
      return;
    }

    const randomCharacter = buildRandomCharacterFormValue({
      allAvatars: AVATARS,
      availableAvatars,
      isJoinMode,
      randomNames: RANDOM_NAMES,
    });
    if (!randomCharacter) {
      this.notificationService.showError(CharacterCreationErrorMessage.NoAvailableAvatar);
      return;
    }
    this.bonusSelection.set(randomCharacter.bonusBase);
    const diceType = randomCharacter.attackDice === DiceOption.D6 ? DiceType.Attack : DiceType.Defense;
    this.diceSelectionD6.set(diceType);

    this.characterForm().patchValue(randomCharacter, { emitEvent: false });
    this.updateSelectedAvatar(randomCharacter.avatar, false);
  }

  retryJoinableGame(): void {
    this.joinUnavailableMessage.set(null);
  }

  returnToHome(): void {
    void this.router.navigate([APP_ROUTE_LINKS.home]);
  }

  selectAvatar(avatar: string): void {
    if (!this.isAvatarAvailable(avatar)) {
      return;
    }

    this.characterForm().patchValue({ avatar });
    this.characterForm().get('avatar')?.markAsTouched();
  }

  isAvatarAvailable(avatar: string): boolean {
    return this.availableAvatars().includes(avatar);
  }

  getAvatarName(avatar: string): string {
    return getAvatarDisplayName(avatar);
  }

  getNameErrorMessage(): string | null {
    return getCharacterNameErrorMessage(this.characterForm().get('name'));
  }

  private watchDiceSelection(): void {
    const form = this.characterForm();
    form.get(DiceType.Attack)?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.updateDice(DiceType.Attack);
    });
    form.get(DiceType.Defense)?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.updateDice(DiceType.Defense);
    });
  }

  private updateDice(dice: DiceType): void {
    const form = this.characterForm();
    const selectedDice = form.get(dice)?.value;
    if (!selectedDice) return;

    const counterpart = selectedDice === DiceOption.D4 ? DiceOption.D6 : DiceOption.D4;
    const counterpartControl = dice === DiceType.Attack ? DiceType.Defense : DiceType.Attack;
    form.patchValue({ [counterpartControl]: counterpart }, { emitEvent: false });
  }

  calculateStat(statType: BonusOption): string {
    const bonusBase = this.characterForm().get('bonusBase')?.value;
    const baseValue = statType === BonusOption.Health ? BASE_HEALTH : BASE_SPEED;
    return bonusBase === statType ? (baseValue + BONUS_STAT_INCREASE).toString() : baseValue.toString();
  }

  calculateDiceStat(dice: DiceType): string {
    const base = dice === DiceType.Attack ? BASE_ATTACK : BASE_DEFENSE;
    const selectedDice = this.characterForm().get(dice)?.value;

    if (selectedDice === DiceOption.D4) {
      return `${base} + D4 (${base}-${base + DICE_D4})`;
    }
    if (selectedDice === DiceOption.D6) {
      return `${base} + D6 (${base}-${base + DICE_D6})`;
    }
    return base.toString();
  }

  toggleBonus(): void {
    const option = this.bonusSelection() === BonusOption.Speed ? BonusOption.Health : BonusOption.Speed;
    this.characterForm().patchValue({ bonusBase: option });
    this.bonusSelection.set(option);
  }

  toggleDice(): void {
    const d6 = this.diceSelectionD6() === DiceType.Attack ? DiceType.Defense : DiceType.Attack;
    const updatedAttackDice = d6 === DiceType.Attack ? DiceOption.D6 : DiceOption.D4;
    const updatedDefenseDice = d6 === DiceType.Defense ? DiceOption.D6 : DiceOption.D4;
    this.characterForm().patchValue({ attackDice: updatedAttackDice });
    this.characterForm().patchValue({ defenseDice: updatedDefenseDice });

    this.diceSelectionD6.set(d6);
  }

  isSpeedBonus(): boolean {
    return this.bonusSelection() === BonusOption.Speed;
  }

  isDefenseDiceD6(): boolean {
    return this.diceSelectionD6() === DiceType.Defense;
  }

  private updateAvailableAvatars(avatarState: JoinableGameAvatarState): void {
    if (this.characterCreationService.joinableGame) {
      this.characterCreationService.joinableGame.selectedAvatars = avatarState.selectedAvatars;
      this.characterCreationService.joinableGame.reservedAvatars = avatarState.reservedAvatars;
    }

    const nextAvailableAvatars = getAvailableAvatars(this.avatars(), avatarState, this.selectedAvatar);
    this.availableAvatars.set(nextAvailableAvatars);

    const selectedAvatar = this.characterForm().get('avatar')?.value;
    const isOwnSelection = selectedAvatar && selectedAvatar === this.selectedAvatar;

    if (selectedAvatar && !this.availableAvatars().includes(selectedAvatar) && !isOwnSelection) {
      this.characterForm().get('avatar')?.reset('');
    }
  }

  private subscribeToAvatarUpdates(): void {
    this.characterCreationLobbyAvatarService
      .observeAvatarUpdates()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((avatarState) => this.updateAvailableAvatars(avatarState));
  }

  private subscribeToJoinableGameUpdates(joinableGameId?: string): void {
    if (!joinableGameId) {
      return;
    }

    this.characterCreationLobbyAvatarService
      .observeJoinableGameAvatarUpdates(joinableGameId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((avatarState) => this.updateAvailableAvatars(avatarState));
  }

  private updateSelectedAvatar(newAvatar: string | null, shouldPreloadAnimations = true): void {
    const nextAvatar = newAvatar ?? '';
    if (nextAvatar === this.selectedAvatar) {
      return;
    }

    this.selectedAvatar = nextAvatar;
    if (shouldPreloadAnimations && this.selectedAvatar) {
      void this.animationPreloadService.preloadAvatarAnimations(this.selectedAvatar);
    }
    this.characterCreationLobbyAvatarService.updateSelectedAvatar(this.selectedAvatar);
  }

  private readSelectedAvatar(form: FormGroup): string | null {
    const selectedAvatar = form.get('avatar')?.value;
    if (!selectedAvatar || typeof selectedAvatar !== 'string') {
      this.notificationService.showError(CharacterCreationErrorMessage.MissingAvatar);
      return null;
    }
    return selectedAvatar;
  }

  private handleCreationError(error: unknown): Observable<never> {
    this.notificationService.showError(getCharacterCreationErrorMessage(error));
    return EMPTY;
  }

  private navigateToWaiting(waitingState: CharacterCreationWaitingState): void {
    persistWaitingState(sessionStorage, waitingState);
    void this.router.navigate([APP_ROUTE_LINKS.waiting], { state: waitingState });
  }
}
