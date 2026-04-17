import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameMode, Size } from '@app/constants/board.constants';
import { BoardCreationFacadeService } from '@app/services/board/board-creation-facade.service';
import { BoardCreationComponent } from './board-creation.component';

describe('BoardCreationComponent', () => {
    let component: BoardCreationComponent;
    let fixture: ComponentFixture<BoardCreationComponent>;
    let boardCreationFacadeSpy: jasmine.SpyObj<BoardCreationFacadeService>;

    beforeEach(async () => {
        boardCreationFacadeSpy = jasmine.createSpyObj<BoardCreationFacadeService>('BoardCreationFacadeService', ['proceedToEditor']);
        boardCreationFacadeSpy.proceedToEditor.and.returnValue(Promise.resolve());

        await TestBed.configureTestingModule({
            imports: [BoardCreationComponent],
            providers: [provideRouter([]), { provide: BoardCreationFacadeService, useValue: boardCreationFacadeSpy }],
        }).compileComponents();

        fixture = TestBed.createComponent(BoardCreationComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should default to classic mode with small size', () => {
        expect(component.selectedMode).toBe(GameMode.Classic);
        expect(component.selectedSize).toBe(Size.Small);
    });

    it('should switch to CTF mode when selected', () => {
        component.selectMode(GameMode.Ctf);

        expect(component.selectedMode).toBe(GameMode.Ctf);
    });

    it('should call proceedToEditor with the selected mode and size', () => {
        component.selectMode(GameMode.Ctf);
        component.selectSize(Size.Medium);

        component.proceedToEditor();

        expect(boardCreationFacadeSpy.proceedToEditor).toHaveBeenCalledWith(GameMode.Ctf, Size.Medium);
    });
});
