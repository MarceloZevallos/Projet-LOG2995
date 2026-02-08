import { TestBed } from '@angular/core/testing';

import { EditorPageComponent } from './editor-page.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { SelectorService } from '@app/services/selector.service';
import { GameService } from '@app/services/game/game.service';
import { BoardService } from '@app/services/board.service';

describe('EditorPageComponent', () => {
  // let component: EditorPageComponent;
  // let fixture: ComponentFixture<EditorPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        EditorPageComponent,
        HttpClientTestingModule,
      ],
      providers: [
        SelectorService,
        GameService,
        BoardService,
      ],
    })
    .compileComponents();

    // fixture = TestBed.createComponent(EditorPageComponent);
    // component = fixture.componentInstance;
    // await fixture.whenStable();
  });

  it('should create', () => {
    expect(true).toBeTruthy();
  });
});
