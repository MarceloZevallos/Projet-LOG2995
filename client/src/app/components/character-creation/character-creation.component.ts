import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { APP_ROUTE_LINKS, AppRoutePath } from '@app/constants/navigation.constants';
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
  MIN_NAME_LENGTH,
  RANDOM_THRESHOLD,
} from '@app/constants/game-creation-page.constants';
import { persistWaitingState, WaitingState } from '@app/pages/waiting-page/waiting-page.helpers';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { generateUserId } from '@app/utils';
import { Character } from '@common/character';
import { getJoinableGameMaxPlayers, JoinableGame, JoinableGameAvatarState } from '@common/joinable-game';
import { catchError, EMPTY, map, Observable, switchMap, tap } from 'rxjs';
import {
  AVATARS,
  CharacterCreationErrorMessage,
  getCharacterCreationErrorMessage,
  RANDOM_NAMES,
  resolveJoinUnavailableMessage,
} from './character-creation.constants';

@Component({
  selector: 'app-character-creation',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './character-creation.component.html',
  styleUrl: './character-creation.component.scss',
})
export class CharacterCreationComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly characterCreationService = inject(CharacterCreationService);
  private readonly joinableGameService = inject(JoinableGameService);
  private readonly joinSocketService = inject(JoinSocketService);
  private readonly notificationService = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly avatars = signal<string[]>(AVATARS);
  readonly availableAvatars = signal<string[]>([...AVATARS]);
  readonly joinUnavailableMessage = signal<string | null>(null);
  readonly bonusOption = BonusOption;
  readonly diceType = DiceType;

  private selectedAvatar = '';

  readonly characterForm = signal<FormGroup>(
    this.fb.group({
      name: [
        '',
        Validators.compose([
          Validators.required,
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
      this.joinSocketService.joinCharacterCreation(joinableGame);
      this.updateAvailableAvatars({
        selectedAvatars: joinableGame.selectedAvatars ?? [],
        reservedAvatars: joinableGame.reservedAvatars ?? [],
      });
      this.joinSocketService
        .onAvatarsUpdated()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((avatarState) => this.updateAvailableAvatars(avatarState));
      this.characterForm()
        .get('avatar')
        ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((newAvatar) => this.updateSelectedAvatar(newAvatar));
    }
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
    if (!form.valid || this.joinUnavailableMessage()) return;

    const character = this.buildCharacter(form);
    this.buildCharacterCreationFlow(character, form)
      .pipe(catchError((error) => this.handleCreationError(error)))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  generateRandomCharacter(): void {
    const availableAvatars = this.availableAvatars();
    const avatarPool = availableAvatars.length ? availableAvatars : AVATARS;
    const randomName = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
    const randomAvatar = avatarPool[Math.floor(Math.random() * avatarPool.length)];
    const randomBonus = Math.random() < RANDOM_THRESHOLD ? BonusOption.Health : BonusOption.Speed;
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

  retryJoinableGame(): void {
    this.joinUnavailableMessage.set(null);
  }

  returnToHome(): void {
    void this.router.navigate([APP_ROUTE_LINKS.home]);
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

  private updateAvailableAvatars(avatarState: JoinableGameAvatarState): void {
    if (this.characterCreationService.joinableGame) {
      this.characterCreationService.joinableGame.selectedAvatars = avatarState.selectedAvatars;
      this.characterCreationService.joinableGame.reservedAvatars = avatarState.reservedAvatars;
    }

    const rawSelections = avatarState.selectedAvatars as unknown[];
    const selectedAvatarValues = rawSelections
      .map((selection) => {
        if (selection && typeof selection === 'object' && 'avatar' in selection) {
          return (selection as { avatar: string }).avatar;
        }
        return undefined;
      })
      .filter((value): value is string => typeof value === 'string');

    const unavailableAvatars = new Set([
      ...selectedAvatarValues,
      ...avatarState.reservedAvatars.map((reservation) => reservation.avatar),
    ]);

    const nextAvailableAvatars = this.avatars().filter((avatar) => !unavailableAvatars.has(avatar));
    this.availableAvatars.set(nextAvailableAvatars);

    const selectedAvatar = this.characterForm().get('avatar')?.value;
    const isOwnSelection = selectedAvatar && selectedAvatar === this.selectedAvatar;

    if (isOwnSelection && !this.availableAvatars().includes(selectedAvatar)) {
      this.availableAvatars.update((avatars) => [...avatars, selectedAvatar]);
    }

    if (selectedAvatar && !this.availableAvatars().includes(selectedAvatar) && !isOwnSelection) {
      this.characterForm().get('avatar')?.reset('');
    }
  }

  private updateSelectedAvatar(newAvatar: string | null): void {
    this.selectedAvatar = newAvatar ?? '';
    if (this.characterCreationService.joinableGame && this.selectedAvatar) {
      const id = this.characterCreationService.joinableGame._id ?? '';
      this.joinSocketService.updateSelectedAvatars(id, this.selectedAvatar);
    }
  }

  private buildCharacter(form: FormGroup): Character {
    const formData = form.value;
    const character: Character = {
      name: formData.name,
      avatar: formData.avatar,
      health: formData.bonusBase === BonusOption.Health ? BONUS_HEALTH : BASE_HEALTH,
      speed: formData.bonusBase === BonusOption.Speed ? BONUS_SPEED : BASE_SPEED,
      attack: {
        base: BASE_ATTACK,
        dice: formData.attackDice,
      },
      defense: {
        base: BASE_DEFENSE,
        dice: formData.defenseDice,
      },
    };
    return character;
  }

  private buildWaitingState(params: {
    character: Character;
    joinableGame: JoinableGame;
    organizer: boolean;
  }): WaitingState & { organizer: boolean } {
    return {
      lobbyId: params.joinableGame.roomId,
      userId: generateUserId(),
      gameId: params.joinableGame.game?._id,
      maxPlayers: getJoinableGameMaxPlayers(params.joinableGame),
      character: params.character,
      name: params.character.name,
      avatar: params.character.avatar,
      organizer: params.organizer,
    };
  }

  private navigateToWaiting(state: WaitingState & { organizer: boolean }): void {
    persistWaitingState(sessionStorage, {
      lobbyId: state.lobbyId,
      userId: state.userId,
      gameId: state.gameId,
      maxPlayers: state.maxPlayers,
      name: state.name,
      avatar: state.avatar,
      character: state.character,
      organizer: state.organizer,
    });
    void this.router.navigate([APP_ROUTE_LINKS.waiting], { state });
  }

  private buildCharacterCreationFlow(character: Character, form: FormGroup): Observable<void> {
    if (this.characterCreationService.previousPage === AppRoutePath.GameCreation) {
      return this.createOrganizerFlow(character, form);
    }

    if (this.characterCreationService.previousPage === AppRoutePath.JoinGame) {
      return this.createJoinerFlow(character, form);
    }

    return EMPTY;
  }

  private createOrganizerFlow(character: Character, form: FormGroup): Observable<void> {
    this.joinUnavailableMessage.set(null);
    const socketId = this.joinSocketService.getSocketId();
    const selectedAvatar = this.readSelectedAvatar(form);
    if (!selectedAvatar) {
      return EMPTY;
    }

    const joinableGameData: Partial<JoinableGame> = {
      game: this.characterCreationService.game,
      playerSocketIds: socketId ? [socketId] : [],
      selectedAvatars: socketId ? [{ avatar: selectedAvatar, socketId }] : [],
    };

    return this.characterCreationService.createCharacter(character).pipe(
      switchMap(() => this.joinableGameService.createJoinableGame(joinableGameData)),
      tap((joinableGame) => {
        this.joinSocketService.joinRoom(joinableGame);
        const waitingState = this.buildWaitingState({
          character,
          joinableGame,
          organizer: true,
        });
        this.navigateToWaiting(waitingState);
      }),
      map(() => undefined),
    );
  }

  private createJoinerFlow(character: Character, form: FormGroup): Observable<void> {
    const joinableGame = this.characterCreationService.joinableGame;
    if (!joinableGame?._id) {
      this.notificationService.showError(CharacterCreationErrorMessage.MissingJoinableGame);
      return EMPTY;
    }

    const playerSocketId = this.joinSocketService.getSocketId();
    if (!playerSocketId) {
      this.notificationService.showError(CharacterCreationErrorMessage.MissingPlayerSocket);
      return EMPTY;
    }

    const selectedAvatar = this.readSelectedAvatar(form);
    if (!selectedAvatar) {
      return EMPTY;
    }

    return this.joinableGameService.getJoinableGameAvailability(joinableGame._id, playerSocketId).pipe(
      switchMap((availability) => {
        if (!availability.available) {
          const message = resolveJoinUnavailableMessage(availability.reason);
          this.joinUnavailableMessage.set(message);
          this.notificationService.showError(message);
          return EMPTY;
        }

        const availableJoinableGame = availability.joinableGame;
        if (!availableJoinableGame?._id) {
          this.notificationService.showError(CharacterCreationErrorMessage.MissingJoinableGame);
          return EMPTY;
        }

        this.joinUnavailableMessage.set(null);
        return this.joinableGameService.joinJoinableGame(availableJoinableGame._id, playerSocketId, selectedAvatar);
      }),
      tap((updatedJoinableGame) => {
        this.characterCreationService.joinableGame = updatedJoinableGame;
        this.joinSocketService.joinRoom(updatedJoinableGame);
        const waitingState = this.buildWaitingState({
          character,
          joinableGame: updatedJoinableGame,
          organizer: false,
        });
        this.navigateToWaiting(waitingState);
      }),
      map(() => undefined),
    );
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
}
