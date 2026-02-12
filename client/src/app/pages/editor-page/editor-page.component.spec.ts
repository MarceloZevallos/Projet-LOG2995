import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Routes } from '@angular/router';
import { Grid } from '@app/classes/grid';
import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { BoardService } from '@app/services/board.service';
import { GameService } from '@app/services/game/game.service';
import { GridService } from '@app/services/game/grid/grid.service';
import { SelectorService } from '@app/services/selector.service';
import { of } from 'rxjs';
import { EditorPageComponent } from './editor-page.component';

const routes: Routes = [];

describe('EditorPageComponent', () => {
  let component: EditorPageComponent;
  let fixture: ComponentFixture<EditorPageComponent>;
  let gridServiceSpy: jasmine.SpyObj<GridService>;
  let selectorServiceSpy: jasmine.SpyObj<SelectorService>;
  let gameServiceSpy: jasmine.SpyObj<GameService>;
  let boardServiceSpy: jasmine.SpyObj<BoardService>;
  const gridInstance = new Grid('Small');

  beforeEach(async () => {
    gridServiceSpy = jasmine.createSpyObj<GridService>('GridService', ['createGrid'], { mode: 'classic' });
    gridServiceSpy.createGrid.and.returnValue(gridInstance);

    selectorServiceSpy = jasmine.createSpyObj<SelectorService>('SelectorService', ['initItems', 'deactivateItems', 'getActiveItem'], {
      tiles: [],
      objects: [],
    });

    gameServiceSpy = jasmine.createSpyObj<GameService>('GameService', ['createGame']);
    gameServiceSpy.createGame.and.returnValue(of());

    boardServiceSpy = jasmine.createSpyObj<BoardService>('BoardService', ['createBoard']);
    boardServiceSpy.createBoard?.and.returnValue(new (BoardService)().createBoard());

    await TestBed.configureTestingModule({
      imports: [
        EditorPageComponent,
        HttpClientTestingModule,
      ],
      providers: [
        { provide: GridService, useValue: gridServiceSpy },
        { provide: SelectorService, useValue: selectorServiceSpy },
        { provide: GameService, useValue: gameServiceSpy },
        { provide: BoardService, useValue: boardServiceSpy },
        provideRouter(routes),
      ],
    })
      .compileComponents();

    fixture = TestBed.createComponent(EditorPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should reset board using services on init', () => {
    expect(boardServiceSpy.createBoard).toHaveBeenCalled();
    expect(selectorServiceSpy.initItems).toHaveBeenCalledWith(gridInstance.size);
  });

  it('should render the editor grid component', () => {
    const editorGrid = fixture.debugElement.query(By.directive(EditorGridComponent));
    expect(editorGrid).toBeTruthy();
  });
});
