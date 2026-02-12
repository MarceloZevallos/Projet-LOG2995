import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { Board } from '@app/interfaces/board';
import { SelectorItem } from '@app/interfaces/selector-item';
import { BoardService } from '@app/services/board.service';
import { EditBoardService } from '@app/services/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { SelectorService } from '@app/services/selector.service';
import { Game } from '@common/game';
import { of, throwError } from 'rxjs';
import { EditorPageComponent } from './editor-page.component';

describe('EditorPageComponent', () => {
  let component: EditorPageComponent;
  let fixture: ComponentFixture<EditorPageComponent>;
  let boardServiceSpy: jasmine.SpyObj<BoardService>;
  let selectorServiceSpy: jasmine.SpyObj<SelectorService>;
  let editServiceSpy: jasmine.SpyObj<EditBoardService>;
  let gameServiceSpy: jasmine.SpyObj<GameService>;
  let openDialogSpy: jasmine.Spy;

  const makeBoard = (name = '', description = ''): Board => ({
    name,
    description,
    size: 'Small',
    mode: 'classic',
    grid: new Grid('Small'),
  });

  const setValidForm = () => {
    component.metaForm.setValue({
      name: 'Test Board',
      description: 'Test Description',
    });
  };

  const makeSelectorItem = (): SelectorItem => ({
    path: '/assets/tiles/base.png',
    texture: 'base',
    textureDisplay: 'Base',
    description: 'Base',
    isActive: false,
    apply: jasmine.createSpy('apply'),
  });

  beforeEach(async () => {
    boardServiceSpy = jasmine.createSpyObj<BoardService>(
      'BoardService',
      ['createBoard', 'setConfig', 'getCellLine', 'validateBoard', 'boardToPayload'],
      { config: { size: 'Small', mode: 'classic' } },
    );
    selectorServiceSpy = jasmine.createSpyObj<SelectorService>(
      'SelectorService',
      ['initItems', 'initItemsEdit', 'deactivateItems', 'getActiveItem', 'isTile'],
      { tiles: [], objects: [] },
    );
    editServiceSpy = jasmine.createSpyObj<EditBoardService>('EditBoardService', ['getBoard']);
    gameServiceSpy = jasmine.createSpyObj<GameService>('GameService', ['createGame', 'updateGame']);

    boardServiceSpy.createBoard.and.returnValue(makeBoard());
    boardServiceSpy.getCellLine.and.callFake((_grid, _last, current) => [current]);
    boardServiceSpy.validateBoard.and.returnValue({ isValid: true, message: '' });
    boardServiceSpy.boardToPayload.and.returnValue({} as never);

    await TestBed.configureTestingModule({
      imports: [EditorPageComponent],
      providers: [
        { provide: BoardService, useValue: boardServiceSpy },
        { provide: SelectorService, useValue: selectorServiceSpy },
        { provide: EditBoardService, useValue: editServiceSpy },
        { provide: GameService, useValue: gameServiceSpy },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditorPageComponent);
    component = fixture.componentInstance;
    openDialogSpy = spyOn(component as unknown as { openDialog: (message: string) => void }, 'openDialog');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('ngOnInit should create a new board when theres no id', async () => {
    spyOn(component, 'getEditBoardId').and.returnValue(undefined);
    spyOn(sessionStorage, 'getItem').and.callFake((key: string) => (key === 'size' ? 'Small' : 'classic'));

    await component.ngOnInit();

    expect(boardServiceSpy.setConfig).toHaveBeenCalledWith('classic', 'Small');
    expect(boardServiceSpy.createBoard).toHaveBeenCalled();
    expect(selectorServiceSpy.initItems).toHaveBeenCalledWith('Small');
    expect(component.isLoading).toBeFalse();
  });

  it('ngOnInit should get an existing board when id exists', async () => {
    const board = makeBoard('Loaded', 'From Service');
    editServiceSpy.boardId = 'abc';
    editServiceSpy.objects = { spawn: [] } as never;
    editServiceSpy.getBoard.and.resolveTo(board);

    await component.ngOnInit();

    expect(editServiceSpy.getBoard).toHaveBeenCalled();
    expect(component.metaForm.value).toEqual({ name: 'Loaded', description: 'From Service' });
    expect(selectorServiceSpy.initItemsEdit).toHaveBeenCalledWith(board, editServiceSpy.objects);
  });

  it('getEditBoardId should read sessionStorage when id is missing', () => {
    editServiceSpy.boardId = undefined;
    spyOn(sessionStorage, 'getItem').and.returnValue('xyz');
    expect(component.getEditBoardId()).toBe('xyz');

    (sessionStorage.getItem as jasmine.Spy).and.returnValue('undefined');
    expect(component.getEditBoardId()).toBeUndefined();
  });

  it('onItemClick should deactivate and activate the selected item', () => {
    const item = makeSelectorItem();
    component.onItemClick(item);
    expect(selectorServiceSpy.deactivateItems).toHaveBeenCalled();
    expect(item.isActive).toBeTrue();
  });

  it('onCellClick should apply active item on left click', () => {
    const cell = new Cell(0, 0);
    const activeItem = makeSelectorItem();
    selectorServiceSpy.getActiveItem.and.returnValue(activeItem);
    const event = { button: 0, preventDefault: jasmine.createSpy('preventDefault') } as unknown as MouseEvent;

    component.onCellClick({ cell, event });

    expect(component.isLeftMouseDown).toBeTrue();
    expect(activeItem.apply).toHaveBeenCalledWith(cell);
  });

  it('onCellClick should reset tile/object on right click, according to isShiftDown', () => {
    const cell = new Cell(0, 0);
    spyOn(cell, 'resetTile');
    spyOn(cell, 'resetObject');
    const event = { button: 2, preventDefault: jasmine.createSpy('preventDefault') } as unknown as MouseEvent;

    component.isShiftDown = false;
    component.onCellClick({ cell, event });
    expect(cell.resetTile).toHaveBeenCalled();

    component.isShiftDown = true;
    component.onCellClick({ cell, event });
    expect(cell.resetObject).toHaveBeenCalled();
  });

  it('onCellMouseEnter should apply selected tiles on drag', () => {
    const cellA = new Cell(0, 0);
    const cellB = new Cell(1, 0);
    const activeItem = makeSelectorItem();
    selectorServiceSpy.getActiveItem.and.returnValue(activeItem);
    selectorServiceSpy.isTile.and.returnValue(true);
    boardServiceSpy.getCellLine.and.returnValue([cellA, cellB]);

    component.board = makeBoard();
    component.isLeftMouseDown = true;
    component.lastCellHovered = cellA;

    component.onCellMouseEnter(cellB);

    expect(activeItem.apply).toHaveBeenCalledTimes(2);
    expect(component.lastCellHovered).toBe(cellB);
  });

  it('onCellMouseEnter should reset tiles on right click and drag', () => {
    const cellA = new Cell(0, 0);
    const cellB = new Cell(1, 0);
    spyOn(cellA, 'resetTile');
    spyOn(cellB, 'resetTile');
    boardServiceSpy.getCellLine.and.returnValue([cellA, cellB]);

    component.board = makeBoard();
    component.isRightMouseDown = true;
    component.lastCellHovered = cellA;

    component.onCellMouseEnter(cellB);

    expect(cellA.resetTile).toHaveBeenCalled();
    expect(cellB.resetTile).toHaveBeenCalled();
  });

  it('reset should reget board from db when id exists', async () => {
    const board = makeBoard('Reloaded', 'Board');
    spyOn(component, 'getEditBoardId').and.returnValue('abc');
    editServiceSpy.getBoard.and.resolveTo(board);

    await component.reset();

    expect(editServiceSpy.getBoard).toHaveBeenCalled();
    expect(component.metaForm.value).toEqual({ name: 'Reloaded', description: 'Board' });
    expect(selectorServiceSpy.initItemsEdit).toHaveBeenCalled();
  });

  it('reset should create a board when no id exists', async () => {
    spyOn(component, 'getEditBoardId').and.returnValue(undefined);
    spyOn(component, 'resetNewBoard');

    await component.reset();

    expect(component.resetNewBoard).toHaveBeenCalled();
    expect(boardServiceSpy.createBoard).toHaveBeenCalled();
  });

  it('resetNewBoard should clear state and initialise selector', () => {
    component.board = makeBoard();
    Cell.nextId = 7;

    component.resetNewBoard();

    expect(Cell.nextId).toBe(0);
    expect(selectorServiceSpy.initItems).toHaveBeenCalledWith('Small');
    expect(component.isSaving).toBeFalse();
  });

  it('onCellUnclick should clear mouse state', () => {
    component.isLeftMouseDown = true;
    component.isRightMouseDown = true;
    component.isShiftDown = true;

    component.onCellUnclick();

    expect(component.isLeftMouseDown).toBeFalse();
    expect(component.isRightMouseDown).toBeFalse();
    expect(component.isShiftDown).toBeFalse();
  });

  it('should update shiftDown from keyboard events', () => {
    component.onShiftDown(new KeyboardEvent('keydown', { key: 'Shift' }));
    expect(component.isShiftDown).toBeTrue();

    component.handleKeyUp(new KeyboardEvent('keyup', { key: 'Shift' }));
    expect(component.isShiftDown).toBeFalse();
  });

  it('saveBoard should stop when form is invalid', () => {
    component.board = makeBoard();
    spyOn(component.metaForm, 'markAllAsTouched');

    component.saveBoard();

    expect(component.metaForm.markAllAsTouched).toHaveBeenCalled();
    expect(openDialogSpy).toHaveBeenCalled();
  });

  it('saveBoard should stop when validation fails', () => {
    component.board = makeBoard();
    setValidForm();
    boardServiceSpy.validateBoard.and.returnValue({ isValid: false, message: 'Bad' });

    component.saveBoard();

    expect(boardServiceSpy.boardToPayload).not.toHaveBeenCalled();
    expect(component.isSaving).toBeFalse();
    expect(openDialogSpy).toHaveBeenCalled();
  });

  it('saveBoard should create a new game if no id exist', () => {
    component.board = makeBoard();
    setValidForm();
    spyOn(component, 'getEditBoardId').and.returnValue(undefined);
    spyOn(sessionStorage, 'setItem');
    gameServiceSpy.createGame.and.returnValue(of({ _id: 'new-id' } as Game));

    component.saveBoard();

    expect(gameServiceSpy.createGame).toHaveBeenCalled();
    expect(editServiceSpy.boardId).toBe('new-id');
    expect(sessionStorage.setItem).toHaveBeenCalledWith('id', 'new-id');
    expect(openDialogSpy).toHaveBeenCalled();
  });

  it('saveBoard should update existing game when id exists', () => {
    component.board = makeBoard();
    setValidForm();
    spyOn(component, 'getEditBoardId').and.returnValue('abc');
    gameServiceSpy.updateGame.and.returnValue(of({} as Game));

    component.saveBoard();

    expect(gameServiceSpy.updateGame).toHaveBeenCalled();
    expect(openDialogSpy).toHaveBeenCalled();
  });

  it('saveBoard should handle create errors', () => {
    component.board = makeBoard();
    setValidForm();
    spyOn(component, 'getEditBoardId').and.returnValue(undefined);
    gameServiceSpy.createGame.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Invalid' } })),
    );

    component.saveBoard();

    expect(component.isSaving).toBeFalse();
    expect(openDialogSpy).toHaveBeenCalled();
  });

  it('saveBoard should handle update errors', () => {
    component.board = makeBoard();
    setValidForm();
    spyOn(component, 'getEditBoardId').and.returnValue('abc');
    gameServiceSpy.updateGame.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: 'Server error' })),
    );

    component.saveBoard();

    expect(component.isSaving).toBeFalse();
    expect(openDialogSpy).toHaveBeenCalled();
  });

  it('preventContext should prevent the default event action', () => {
    const event = { preventDefault: jasmine.createSpy('preventDefault') } as unknown as MouseEvent;
    component.preventContext(event);
    expect(event.preventDefault).toHaveBeenCalled();
  });
});
