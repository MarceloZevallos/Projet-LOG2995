import { ComponentFixture, TestBed } from '@angular/core/testing';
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
} from '@app/constants/game-creation-page.constants';
import { AppRoutePath } from '@app/constants/navigation.constants';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { Character } from '@common/character';
import { Game } from '@common/game';
import { JoinableGame, JoinableGameAvatarState } from '@common/joinable-game';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { CharacterCreationComponent } from './character-creation.component';
import { CharacterCreationErrorMessage } from './character-creation.constants';

const mockGame: Game = {
  _id: 'game-id',
  name: 'Arena',
  description: 'Description',
  size: 10,
  mode: 0,
  grid: [],
  listIndex: 0,
  isHidden: false,
  lastModified: new Date(),
  previewImage: '',
};

const mockJoinableGame: JoinableGame = {
  _id: 'joinable-game-id',
  game: mockGame,
  playerSocketIds: [],
  characterCreationSocketIds: [],
  roomId: 'room-1',
  selectedAvatars: [],
  reservedAvatars: [],
};

const mockCharacter: Character = {
  name: 'Ares',
  avatar: 'assets/avatars/Ares.png',
  health: 8,
  speed: 6,
  attack: { base: 4, dice: DiceOption.D4 },
  defense: { base: 4, dice: DiceOption.D6 },
};

describe('CharacterCreationComponent', () => {
  let component: CharacterCreationComponent;
  let fixture: ComponentFixture<CharacterCreationComponent>;
  let characterCreationServiceSpy: jasmine.SpyObj<CharacterCreationService>;
  let joinableGameServiceSpy: jasmine.SpyObj<JoinableGameService>;
  let joinSocketServiceSpy: jasmine.SpyObj<JoinSocketService>;
  let notificationServiceSpy: jasmine.SpyObj<NotificationService>;
  let animationPreloadServiceSpy: jasmine.SpyObj<AnimationPreloadService>;

  const setPreviousPage = (previousPage: AppRoutePath.JoinGame | AppRoutePath.GameCreation): void => {
    Object.defineProperty(characterCreationServiceSpy, 'previousPage', {
      value: previousPage,
      configurable: true,
    });
  };

  beforeEach(async () => {
    characterCreationServiceSpy = jasmine.createSpyObj<CharacterCreationService>('CharacterCreationService', ['createCharacter'], {
      previousPage: AppRoutePath.JoinGame,
      game: mockGame,
      joinableGame: mockJoinableGame,
    });
    joinableGameServiceSpy = jasmine.createSpyObj<JoinableGameService>('JoinableGameService', [
      'getJoinableGameAvailability',
      'getJoinableGame',
      'joinJoinableGame',
      'createJoinableGame',
    ]);
    joinSocketServiceSpy = jasmine.createSpyObj<JoinSocketService>('JoinSocketService', [
      'getSocketId',
      'joinRoom',
      'joinCharacterCreation',
      'onJoinableGamesUpdated',
      'onAvatarsUpdated',
      'updateSelectedAvatars',
    ]);
    notificationServiceSpy = jasmine.createSpyObj<NotificationService>('NotificationService', ['showError', 'showSuccess']);
    animationPreloadServiceSpy = jasmine.createSpyObj<AnimationPreloadService>('AnimationPreloadService', [
      'preloadAvatarAnimations',
      'preloadAvatarAnimationsForAvatars',
    ]);

    joinSocketServiceSpy.onAvatarsUpdated.and.returnValue(of({ selectedAvatars: [], reservedAvatars: [] }));
    joinSocketServiceSpy.onJoinableGamesUpdated.and.returnValue(EMPTY);
    characterCreationServiceSpy.createCharacter.and.returnValue(of(mockCharacter));
    joinableGameServiceSpy.getJoinableGameAvailability.and.returnValue(of({ available: true, joinableGame: mockJoinableGame }));
    joinableGameServiceSpy.joinJoinableGame.and.returnValue(of(mockJoinableGame));
    joinableGameServiceSpy.createJoinableGame.and.returnValue(of(mockJoinableGame));
    joinableGameServiceSpy.getJoinableGame.and.returnValue(of(mockJoinableGame));
    animationPreloadServiceSpy.preloadAvatarAnimations.and.returnValue(Promise.resolve());
    animationPreloadServiceSpy.preloadAvatarAnimationsForAvatars.and.returnValue(Promise.resolve());

    await TestBed.configureTestingModule({
      imports: [CharacterCreationComponent],
      providers: [
        { provide: CharacterCreationService, useValue: characterCreationServiceSpy },
        { provide: JoinableGameService, useValue: joinableGameServiceSpy },
        { provide: JoinSocketService, useValue: joinSocketServiceSpy },
        { provide: NotificationService, useValue: notificationServiceSpy },
        { provide: AnimationPreloadService, useValue: animationPreloadServiceSpy },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate']) },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CharacterCreationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should avoid preloading every avatar animation on init', () => {
    expect(animationPreloadServiceSpy.preloadAvatarAnimationsForAvatars).not.toHaveBeenCalled();
  });

  it('should show an error instead of throwing when the join socket id is missing', () => {
    setPreviousPage(AppRoutePath.JoinGame);
    joinSocketServiceSpy.getSocketId.and.returnValue(undefined);

    component.characterForm().setValue({
      name: 'Ares',
      lobbyId: '',
      avatar: 'assets/avatars/Ares.png',
      bonusBase: BonusOption.Health,
      attackDice: DiceOption.D4,
      defenseDice: DiceOption.D6,
    });

    expect(() => component.createCharacter()).not.toThrow();
    expect(notificationServiceSpy.showError).toHaveBeenCalledWith('Connexion au lobby introuvable. Veuillez reessayer.');
  });

  it('should show a notification when character creation fails', async () => {
    setPreviousPage(AppRoutePath.GameCreation);
    characterCreationServiceSpy.createCharacter.and.returnValue(
      throwError(() => ({ error: { message: 'Erreur test' } })),
    );
    joinSocketServiceSpy.getSocketId.and.returnValue('socket-id');

    component.characterForm().setValue({
      name: 'Ares',
      lobbyId: '',
      avatar: 'assets/avatars/Ares.png',
      bonusBase: BonusOption.Health,
      attackDice: DiceOption.D4,
      defenseDice: DiceOption.D6,
    });

    expect(() => component.createCharacter()).not.toThrow();
    await fixture.whenStable();
    expect(notificationServiceSpy.showError).toHaveBeenCalledWith('Erreur test');
  });

  it('should show character creation mode and joinable game name if applicable', () => {
    setPreviousPage(AppRoutePath.GameCreation);
    expect(component.isGameCreationMode()).toBeTrue();
    expect(component.getJoinableGameName()).toBe(mockJoinableGame.game.name);
  });

  it('should generate a random character', () => {
    spyOn(Math, 'random').and.returnValue(0);

    component.generateRandomCharacter();

    const form = component.characterForm();
    expect(form.get('name')?.value).toBeTruthy();
    expect(form.get('avatar')?.value).toBeTruthy();
    expect(form.get('bonusBase')?.value).toBeTruthy();
  });

  it('should avoid animation preloading when generating a random character', () => {
    spyOn(Math, 'random').and.returnValue(0);
    animationPreloadServiceSpy.preloadAvatarAnimations.calls.reset();
    joinSocketServiceSpy.updateSelectedAvatars.calls.reset();

    component.generateRandomCharacter();

    expect(animationPreloadServiceSpy.preloadAvatarAnimations).not.toHaveBeenCalled();
    expect(joinSocketServiceSpy.updateSelectedAvatars).toHaveBeenCalled();
  });

  it('should refuse random avatar generation in join mode when all avatars are unavailable', () => {
    setPreviousPage(AppRoutePath.JoinGame);

    (component as unknown as { updateAvailableAvatars(avatarState: JoinableGameAvatarState): void }).updateAvailableAvatars({
      selectedAvatars: [],
      reservedAvatars: component.avatars().map((avatar, index) => ({
        avatar,
        socketId: `socket-${index}`,
      })),
    });
    component.characterForm().patchValue({ avatar: '' });

    component.generateRandomCharacter();

    expect(notificationServiceSpy.showError).toHaveBeenCalledWith(CharacterCreationErrorMessage.NoAvailableAvatar);
    expect(component.characterForm().get('avatar')?.value).toBe('');
  });

  it('should change stats and dices based on selection', () => {
    component.characterForm().patchValue({
      bonusBase: BonusOption.Health,
      attackDice: DiceOption.D4,
      defenseDice: DiceOption.D6,
    });

    expect(component.calculateStat(BonusOption.Health)).toBe((BASE_HEALTH + BONUS_STAT_INCREASE).toString());
    expect(component.calculateStat(BonusOption.Speed)).toBe(BASE_SPEED.toString());

    expect(component.calculateDiceStat(DiceType.Attack)).toBe(`${BASE_ATTACK} + D4 (${BASE_ATTACK}-${BASE_ATTACK + DICE_D4})`);
    expect(component.calculateDiceStat(DiceType.Defense)).toBe(`${BASE_DEFENSE} + D6 (${BASE_DEFENSE}-${BASE_DEFENSE + DICE_D6})`);

    component.characterForm().patchValue({ attackDice: '', defenseDice: '' });
    expect(component.calculateDiceStat(DiceType.Attack)).toBe(BASE_ATTACK.toString());
  });

  it('should keep dice selections opposites', () => {
    component.ngOnInit();

    component.characterForm().patchValue({ attackDice: DiceOption.D4 });
    expect(component.characterForm().get('defenseDice')?.value).toBe(DiceOption.D6);

    component.characterForm().patchValue({ defenseDice: DiceOption.D6 });
    expect(component.characterForm().get('attackDice')?.value).toBe(DiceOption.D4);
  });


  it('should update selected avatar when changed on join page', () => {
    setPreviousPage(AppRoutePath.JoinGame);
    component.ngOnInit();

    component.characterForm().patchValue({ avatar: 'assets/avatars/Ares.png' });

    expect(joinSocketServiceSpy.updateSelectedAvatars).toHaveBeenCalled();
    expect(animationPreloadServiceSpy.preloadAvatarAnimations).toHaveBeenCalledWith('assets/avatars/Ares.png');
  });

  it('should keep your own avatar available when reserved', () => {
    setPreviousPage(AppRoutePath.JoinGame);
    const avatarUpdates = new Subject<JoinableGameAvatarState>();
    joinSocketServiceSpy.onAvatarsUpdated.and.returnValue(avatarUpdates.asObservable());

    component.ngOnInit();
    const ownAvatar = component.avatars()[0];
    component.characterForm().patchValue({ avatar: ownAvatar });

    avatarUpdates.next({
      selectedAvatars: [],
      reservedAvatars: [{ avatar: ownAvatar, socketId: 'socket-1' }],
    });

    expect(component.availableAvatars()).toContain(ownAvatar);
  });

  it('should refresh available avatars when a virtual player takes one in the lobby', async () => {
    setPreviousPage(AppRoutePath.JoinGame);
    const joinableGameUpdates = new Subject<void>();
    const updatedJoinableGame: JoinableGame = {
      ...mockJoinableGame,
      selectedAvatars: [{ socketId: 'virtual-1', avatar: 'assets/avatars/Zeus.png' }],
    };

    fixture.destroy();
    joinSocketServiceSpy.onJoinableGamesUpdated.and.returnValue(joinableGameUpdates.asObservable());
    joinableGameServiceSpy.getJoinableGame.and.returnValue(of(updatedJoinableGame));

    fixture = TestBed.createComponent(CharacterCreationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    joinableGameUpdates.next();

    expect(component.availableAvatars()).not.toContain('assets/avatars/Zeus.png');
  });

  it('should reset avatar when unavailable and not your own selection', () => {
    setPreviousPage(AppRoutePath.JoinGame);
    const avatarUpdates = new Subject<JoinableGameAvatarState>();
    joinSocketServiceSpy.onAvatarsUpdated.and.returnValue(avatarUpdates.asObservable());

    component.ngOnInit();
    const otherAvatar = component.avatars()[1];
    component.characterForm().patchValue({ avatar: otherAvatar });
    (component as unknown as { selectedAvatar: string }).selectedAvatar = 'other-avatar';

    avatarUpdates.next({
      selectedAvatars: [],
      reservedAvatars: [{ avatar: otherAvatar, socketId: 'socket-2' }],
    });

    expect(component.characterForm().get('avatar')?.value).toBe('');
  });

  it('should show error when joiner has no selected avatar', () => {
    setPreviousPage(AppRoutePath.JoinGame);
    joinSocketServiceSpy.getSocketId.and.returnValue('socket-id');

    component.characterForm().setValue({
      name: 'Ares',
      lobbyId: '',
      avatar: 0 as unknown as string,
      bonusBase: BonusOption.Health,
      attackDice: DiceOption.D4,
      defenseDice: DiceOption.D6,
    });

    component.createCharacter();

    expect(notificationServiceSpy.showError).toHaveBeenCalled();
  });

  it('should set join unavailable message when joinable game is not available', () => {
    setPreviousPage(AppRoutePath.JoinGame);
    joinSocketServiceSpy.getSocketId.and.returnValue('socket-id');
    joinableGameServiceSpy.getJoinableGameAvailability.and.returnValue(
      of({ available: false, reason: 'full' }),
    );

    component.characterForm().setValue({
      name: 'Ares',
      lobbyId: '',
      avatar: 'assets/avatars/Ares.png',
      bonusBase: BonusOption.Health,
      attackDice: DiceOption.D4,
      defenseDice: DiceOption.D6,
    });

    component.createCharacter();

    expect(component.joinUnavailableMessage()).not.toBeNull();
    expect(notificationServiceSpy.showError).toHaveBeenCalled();
    expect(joinableGameServiceSpy.joinJoinableGame).not.toHaveBeenCalled();
  });
});
