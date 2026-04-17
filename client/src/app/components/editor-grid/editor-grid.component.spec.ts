import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Grid } from '@app/classes/grid';
import { SelectorObject } from '@app/classes/selector-object';
import { ObjectTexture, Size } from '@app/constants/board.constants';
import { PartyPlayer } from '@common/party';
import { EditorGridComponent } from './editor-grid.component';

describe('EditorGridComponent', () => {
  let component: EditorGridComponent;
  let fixture: ComponentFixture<EditorGridComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditorGridComponent],
    })
      .compileComponents();

    fixture = TestBed.createComponent(EditorGridComponent);
    component = fixture.componentInstance;
    component.grid = new Grid(Size.Small);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should emit cellClicked', () => {
    const cell = component.grid.cells[0][0];
    const event = new MouseEvent('click');
    const emitSpy = spyOn(component.cellClicked, 'emit');
    component.onCellClick(cell, event);
    expect(emitSpy).toHaveBeenCalledWith({ cell, event });
  });

  it('should emit cellClicked on activation in readonly mode only', () => {
    const cell = component.grid.cells[0][0];
    const event = new MouseEvent('click');
    const emitSpy = spyOn(component.cellClicked, 'emit');

    component.interactionMode = 'readonly';
    component.onCellActivate(cell, event);

    expect(emitSpy).toHaveBeenCalledWith({ cell, event });
  });

  it('should ignore editor drag events in readonly mode', () => {
    const cell = component.grid.cells[1][1];
    const clickedSpy = spyOn(component.cellClicked, 'emit');
    const hoverSpy = spyOn(component.cellMouseEnter, 'emit');
    const unclickSpy = spyOn(component.cellUnclicked, 'emit');

    component.interactionMode = 'readonly';
    component.onCellClick(cell, new MouseEvent('mousedown'));
    component.onCellMouseEnter(cell);
    component.onCellUnclick();

    expect(clickedSpy).not.toHaveBeenCalled();
    expect(hoverSpy).not.toHaveBeenCalled();
    expect(unclickSpy).not.toHaveBeenCalled();
  });

  it('should emit cellUnclicked', () => {
    const emitSpy = spyOn(component.cellUnclicked, 'emit');
    component.onCellUnclick();
    expect(emitSpy).toHaveBeenCalled();
  });

  it('should emit cellMouseEnter ', () => {
    const cell = component.grid.cells[1][1];
    const emitSpy = spyOn(component.cellMouseEnter, 'emit');
    component.onCellMouseEnter(cell);
    expect(emitSpy).toHaveBeenCalledWith(cell);
  });

  it('should emit gridMouseEnter and  gridMouseLeave', () => {
    const enterSpy = spyOn(component.gridMouseEnter, 'emit');
    const leaveSpy = spyOn(component.gridMouseLeave, 'emit');
    component.onGridMouseEnter();
    component.onGridMouseLeave();
    expect(enterSpy).toHaveBeenCalled();
    expect(leaveSpy).toHaveBeenCalled();
  });

  it('should show player details with an avatar image in the tooltip', () => {
    const cell = component.grid.cells[0][0];
    const player: PartyPlayer = {
      attributes: {
        avatar: 'assets/avatars/Athena.png',
        dice: { attack: 'd6', defense: 'd4' },
        id: 'player-1',
        initialSpawn: { row: 0, col: 0 },
        isOrganizer: false,
        name: 'Athena',
        stats: { attack: 4, defense: 4, maxHealth: 6, speed: 4 },
      },
      state: {
        abandoned: false,
        actionLeft: 1,
        active: true,
        carriedFlag: undefined,
        health: 5,
        movementLeft: 4,
        position: { row: 0, col: 0 },
        spawn: { row: 0, col: 0 },
        team: null,
        victories: 0,
        buff: {
          attack: {},
          health: {},
        },
      },
    };

    fixture.detectChanges();
    component.showTooltip(cell, new MouseEvent('contextmenu'), player);

    const tooltip = fixture.nativeElement.querySelector('.grid-tooltip') as HTMLDivElement;
    expect(tooltip.innerHTML).toContain('<img');
    expect(tooltip.innerHTML).toContain('assets/avatars/Athena.png');
    expect(tooltip.textContent).toContain('Joueur: Athena');
    expect(tooltip.textContent).toContain('PV: 5');
  });

  it('should not allow sanctuary interaction and should mark it as inactive when sanctuary is on cooldown ', () => {
    const sanctuary = new SelectorObject(
      'assets/objects/sanctuary-attack.png',
      ObjectTexture.SanctuaryAttack,
      'Sanctuary Attack',
      '',
      Size.Small,
    );

    const sanctCell = component.grid.cells[1][1];
    sanctuary.apply(sanctCell);
    component.inactiveSanctuaries = [{ row: 1, col: 1 }];
    const coveredCell = component.grid.cells[2][2];

    expect(component.shouldSanctuaryBeUsable(coveredCell)).toBeFalse();
    expect(component.isSanctuaryInactive(sanctCell)).toBeTrue();
  });

  it('should allow sanctuary interaction when sanctuary is active', () => {
    const sanctuary = new SelectorObject(
      'assets/objects/sanctuary-health.png',
      ObjectTexture.SanctuaryHealth,
      'Sanctuary Health',
      '',
      Size.Small,
    );

    const sanctCell = component.grid.cells[1][1];
    sanctuary.apply(sanctCell);
    expect(component.shouldSanctuaryBeUsable(component.grid.cells[2][2])).toBeTrue();
    expect(component.isSanctuaryInactive(sanctCell)).toBeFalse();
  });
});
