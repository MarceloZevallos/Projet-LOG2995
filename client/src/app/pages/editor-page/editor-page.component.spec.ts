import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { GameMode, ObjectTexture, Size } from '@app/constants/board.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import { Board } from '@app/interfaces/board';
import { SelectorItem } from '@app/interfaces/selector-item';
import { BoardValidationService } from '@app/services/board/board-validation.service';
import { EditorLoaderService } from '@app/services/editor/editor-loader.service';
import { EditorMouseService } from '@app/services/editor/editor-mouse.service';
import { EditorSaveService } from '@app/services/editor/editor-save.service';
import { SaveResult } from '@app/services/editor/editor-save.types';
import { SelectorService } from '@app/services/editor/selector.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { Subject } from 'rxjs';
import { EditorPageComponent } from './editor-page.component';

describe('EditorPageComponent', () => {
  let component: EditorPageComponent;
  let fixture: ComponentFixture<EditorPageComponent>;
  let boardValidationServiceSpy: jasmine.SpyObj<BoardValidationService>;
  let selectorServiceSpy: jasmine.SpyObj<SelectorService>;
  let loaderServiceSpy: jasmine.SpyObj<EditorLoaderService>;
  let mouseServiceSpy: jasmine.SpyObj<EditorMouseService>;
  let saveServiceSpy: jasmine.SpyObj<EditorSaveService>;
  let notificationServiceSpy: jasmine.SpyObj<NotificationService>;
  let saveResultSubject: Subject<SaveResult>;

  const makeBoard = (name = '', description = ''): Board => ({
    name,
    description,
    size: Size.Small,
    mode: GameMode.Classic,
    grid: new Grid(Size.Small),
  });

  const setValidForm = () => {
    component.metaForm.setValue({
      name: 'Test Board',
      description: 'Test Description',
    });
  };

  const makeSelectorItem = (): SelectorItem => ({
    path: 'assets/tiles/base.png',
    texture: 'base',
    textureDisplay: 'Base',
    description: 'Base',
    isActive: false,
    apply: jasmine.createSpy('apply'),
  });

  const makePaletteObject = (texture: ObjectTexture) => ({
    path: `assets/objects/${texture}.png`,
    texture,
    textureDisplay: texture,
    description: texture,
    isActive: false,
    maxAmount: 1,
    placedAmount: 0,
    apply: jasmine.createSpy('apply'),
  });

  const initializeComponent = async (board = makeBoard(), boardId?: string) => {
    loaderServiceSpy.getEditBoardId.and.returnValue(boardId);
    loaderServiceSpy.loadBoard.and.resolveTo({ board });
    component.ngOnInit();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    saveResultSubject = new Subject<SaveResult>();

    boardValidationServiceSpy = jasmine.createSpyObj<BoardValidationService>('BoardValidationService', ['validateBoard']);
    selectorServiceSpy = jasmine.createSpyObj<SelectorService>(
      'SelectorService',
      ['initItems', 'initItemsEdit', 'deactivateItems', 'getActiveItem', 'isTile'],
      {
        tiles: [],
        objects: [],
      },
    );
    loaderServiceSpy = jasmine.createSpyObj<EditorLoaderService>('EditorLoaderService', ['getEditBoardId', 'loadBoard', 'resetBoard']);
    mouseServiceSpy = jasmine.createSpyObj<EditorMouseService>(
      'EditorMouseService',
      ['resetMouseState', 'resetAllState', 'handleShiftDown', 'handleShiftUp', 'handleCellClick', 'handleCellMouseEnter'],
      { lastCellHovered: null },
    );
    saveServiceSpy = jasmine.createSpyObj<EditorSaveService>('EditorSaveService', ['saveBoard'], {
      saveResult$: saveResultSubject.asObservable(),
    });
    notificationServiceSpy = jasmine.createSpyObj<NotificationService>('NotificationService', ['showSuccess', 'showError', 'remove'], {
      notifications: signal([]),
    });

    boardValidationServiceSpy.validateBoard.and.returnValue({ isValid: true, message: '', checks: [] });
    loaderServiceSpy.loadBoard.and.resolveTo({ board: makeBoard() });
    loaderServiceSpy.resetBoard.and.resolveTo({ board: makeBoard() });
    saveServiceSpy.saveBoard.and.resolveTo(null);

    await TestBed.configureTestingModule({
      imports: [EditorPageComponent],
      providers: [
        { provide: BoardValidationService, useValue: boardValidationServiceSpy },
        { provide: SelectorService, useValue: selectorServiceSpy },
        { provide: EditorLoaderService, useValue: loaderServiceSpy },
        { provide: EditorMouseService, useValue: mouseServiceSpy },
        { provide: EditorSaveService, useValue: saveServiceSpy },
        { provide: NotificationService, useValue: notificationServiceSpy },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditorPageComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('ngOnInit should get an existing board when id exists', async () => {
    const board = makeBoard('Loaded', 'From Service');

    await initializeComponent(board, 'abc');

    expect(loaderServiceSpy.loadBoard).toHaveBeenCalledWith('abc');
    expect(component.metaForm.value).toEqual({ name: 'Loaded', description: 'From Service' });
  });

  it('onItemClick should deactivate and activate the selected item', () => {
    const item = makeSelectorItem();
    component.onItemClick(item);
    expect(selectorServiceSpy.deactivateItems).toHaveBeenCalled();
    expect(item.isActive).toBeTrue();
  });

  it('objects should hide the flag in classic mode', async () => {
    Object.defineProperty(selectorServiceSpy, 'objects', {
      configurable: true,
      get: () => [
        makePaletteObject(ObjectTexture.Spawn),
        makePaletteObject(ObjectTexture.Flag),
      ],
    });
    await initializeComponent(makeBoard('', ''));

    const textures = component.objects.map((objectItem) => objectItem.texture);
    expect(textures).toContain(ObjectTexture.Spawn);
    expect(textures).not.toContain(ObjectTexture.Flag);
  });

  it('onCellClick should delegate to mouseService', async () => {
    const cell = new Cell(0, 0);
    const event = { button: 0, preventDefault: jasmine.createSpy('preventDefault') } as unknown as MouseEvent;
    await initializeComponent(makeBoard());

    component.onCellClick({ cell, event });

    expect(mouseServiceSpy.handleCellClick).toHaveBeenCalledWith(cell, event, component.board?.grid as Grid);
  });

  it('onCellMouseEnter should delegate to mouseService', async () => {
    const cell = new Cell(0, 0);
    await initializeComponent(makeBoard());

    component.onCellMouseEnter(cell);

    expect(mouseServiceSpy.handleCellMouseEnter).toHaveBeenCalledWith(cell, component.board?.grid as Grid);
  });

  it('reset should call loaderService.resetBoard', async () => {
    const board = makeBoard('Reloaded', 'Board');
    loaderServiceSpy.getEditBoardId.and.returnValue('abc');
    loaderServiceSpy.resetBoard.and.resolveTo({
      board,
      objects: {
        spawn: [],
        attackSanctuaries: [],
        healthSanctuaries: [],
      },
    });

    await component.reset();

    expect(loaderServiceSpy.resetBoard).toHaveBeenCalledWith('abc');
    expect(component.metaForm.value).toEqual({ name: 'Reloaded', description: 'Board' });
  });

  it('reset should work when no id exists', async () => {
    loaderServiceSpy.getEditBoardId.and.returnValue(undefined);
    loaderServiceSpy.resetBoard.and.resolveTo({ board: makeBoard() });

    await component.reset();

    expect(loaderServiceSpy.resetBoard).toHaveBeenCalledWith(undefined);
  });

  it('onCellUnclick should delegate to mouseService', () => {
    component.onCellUnclick();
    expect(mouseServiceSpy.resetAllState).toHaveBeenCalled();
  });

  it('should delegate shift events to mouseService', () => {
    component.onShiftDown(new KeyboardEvent('keydown', { key: 'Shift' }));
    expect(mouseServiceSpy.handleShiftDown).toHaveBeenCalled();

    component.onShiftUp(new KeyboardEvent('keyup', { key: 'Shift' }));
    expect(mouseServiceSpy.handleShiftUp).toHaveBeenCalled();
  });

  it('saveBoard should stop when form is invalid', async () => {
    await initializeComponent(makeBoard());
    spyOn(component.metaForm, 'markAllAsTouched');

    component.saveBoard();

    expect(component.metaForm.markAllAsTouched).toHaveBeenCalled();
    expect(notificationServiceSpy.showError).toHaveBeenCalledWith(
      'Veuillez corriger les champs suivants :\n'
      + '- Le nom du jeu est obligatoire.\n'
      + '- La description est obligatoire.',
    );
  });

  it('should expose specific field error messages for whitespace-only values', async () => {
    await initializeComponent(makeBoard());

    component.metaForm.setValue({ name: '   ', description: '   ' });
    component.metaForm.controls.name.markAsTouched();
    component.metaForm.controls.description.markAsTouched();

    expect(component.nameErrorMessage()).toBe('Le nom du jeu est obligatoire.');
    expect(component.descriptionErrorMessage()).toBe('La description est obligatoire.');
  });

  it('saveBoard should stop when validation fails', async () => {
    await initializeComponent(makeBoard());
    setValidForm();
    saveServiceSpy.saveBoard.and.resolveTo({ success: false, message: 'Bad' });

    component.saveBoard();
    await fixture.whenStable();

    expect(notificationServiceSpy.showError).toHaveBeenCalledWith('Bad');
  });

  it('saveBoard should call saveService when form is valid', async () => {
    await initializeComponent(makeBoard());
    setValidForm();
    loaderServiceSpy.getEditBoardId.and.returnValue(undefined);

    component.saveBoard();
    await fixture.whenStable();

    expect(saveServiceSpy.saveBoard).toHaveBeenCalledWith(component.board as Board, undefined);
  });

  it('saveBoard should call saveService with boardId when editing', async () => {
    await initializeComponent(makeBoard());
    setValidForm();
    loaderServiceSpy.getEditBoardId.and.returnValue('abc');

    component.saveBoard();
    await fixture.whenStable();

    expect(saveServiceSpy.saveBoard).toHaveBeenCalledWith(component.board as Board, 'abc');
  });

  it('should handle save result from saveService', async () => {
    await initializeComponent(makeBoard());
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    saveResultSubject.next({ success: true, message: 'Saved!' });
    await fixture.whenStable();

    expect(notificationServiceSpy.showSuccess).toHaveBeenCalledWith('Saved!');
    expect(navigateSpy).toHaveBeenCalledWith([APP_ROUTE_LINKS.home]);
  });

  it('preventContext should prevent the default event action', () => {
    const event = { preventDefault: jasmine.createSpy('preventDefault') } as unknown as MouseEvent;
    component.preventContext(event);
    expect(event.preventDefault).toHaveBeenCalled();
  });
});
