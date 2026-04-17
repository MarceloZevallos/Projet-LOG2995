import { TestBed } from '@angular/core/testing';
import { Grid } from '@app/classes/grid';
import { SelectorObject } from '@app/classes/selector-object';
import { SPAWN } from '@app/constants/board-mapping.constants';
import { ObjectTexture, Size } from '@app/constants/board.constants';
import { MouseButton } from '@app/constants/editor.constants';
import { BoardGridService } from '@app/services/board/board-grid.service';
import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { EditorMouseService } from './editor-mouse.service';
import { SelectorService } from './selector.service';

describe('EditorMouseService', () => {
    let service: EditorMouseService;
    let selectorServiceSpy: jasmine.SpyObj<SelectorService>;
    let boardGridServiceSpy: jasmine.SpyObj<BoardGridService>;

    beforeEach(() => {
        selectorServiceSpy = jasmine.createSpyObj<SelectorService>(
            'SelectorService',
            ['getActiveItem', 'removeSanctuary', 'isTile', 'isValidSanctuaryPosition'],
        );
        selectorServiceSpy.getActiveItem.and.returnValue(null);
        selectorServiceSpy.isTile.and.returnValue(false);
        selectorServiceSpy.isValidSanctuaryPosition.and.returnValue(true);
        boardGridServiceSpy = jasmine.createSpyObj<BoardGridService>('BoardGridService', ['getCellLine']);

        TestBed.configureTestingModule({
            providers: [
                EditorMouseService,
                SanctuaryService,
                {
                    provide: BoardGridService,
                    useValue: boardGridServiceSpy,
                },
                { provide: SelectorService, useValue: selectorServiceSpy },
            ],
        });

        service = TestBed.inject(EditorMouseService);
    });

    it('should remove attack sanctuary with shift-right-click on any covered tile in the 2x2 area', () => {
        const grid = new Grid(Size.Small);
        const sanctuary = new SelectorObject(
            'assets/objects/sanctuary-attack.png',
            ObjectTexture.SanctuaryAttack,
            'Sanctuary Attack',
            '',
            Size.Small,
        );
        sanctuary.apply(grid.cells[1][1]);
        const coveredTile = grid.cells[2][2];

        service.handleShiftDown(null);
        service.handleCellClick(
            coveredTile,
            {
                button: MouseButton.Right,
                preventDefault: jasmine.createSpy('preventDefault'),
            } as unknown as MouseEvent,
            grid,
        );

        expect(selectorServiceSpy.removeSanctuary).toHaveBeenCalledOnceWith(coveredTile, grid);
    });

    it('should remove health sanctuary with shift-right-click on any covered tile in the 2x2 area', () => {
        const grid = new Grid(Size.Small);
        const sanctuary = new SelectorObject(
            'assets/objects/sanctuary-health.png',
            ObjectTexture.SanctuaryHealth,
            'Sanctuary Health',
            '',
            Size.Small,
        );
        sanctuary.apply(grid.cells[1][1]);
        const coveredTile = grid.cells[2][2];

        service.handleShiftDown(null);
        service.handleCellClick(
            coveredTile,
            {
                button: MouseButton.Right,
                preventDefault: jasmine.createSpy('preventDefault'),
            } as unknown as MouseEvent,
            grid,
        );

        expect(selectorServiceSpy.removeSanctuary).toHaveBeenCalledOnceWith(coveredTile, grid);
    });

    it('should not remove sanctuary without shift when right-clicking on a covered tile', () => {
        const grid = new Grid(Size.Small);
        const sanctuary = new SelectorObject(
            'assets/objects/sanctuary-health.png',
            ObjectTexture.SanctuaryHealth,
            'Sanctuary Health',
            '',
            Size.Small,
        );
        sanctuary.apply(grid.cells[1][1]);
        const coveredTile = grid.cells[2][2];

        service.handleCellClick(
            coveredTile,
            {
                button: MouseButton.Right,
                preventDefault: jasmine.createSpy('preventDefault'),
            } as unknown as MouseEvent,
            grid,
        );

        expect(selectorServiceSpy.removeSanctuary).not.toHaveBeenCalled();
    });

    it('should not place objects continuously while dragging with left mouse button', () => {
        const grid = new Grid(Size.Small);
        const startCell = grid.cells[1][1];
        const endCell = grid.cells[1][2];
        const objectItem = jasmine.createSpyObj('objectItem', ['apply'], { texture: ObjectTexture.Spawn });
        selectorServiceSpy.getActiveItem.and.returnValue(objectItem);
        selectorServiceSpy.isTile.and.returnValue(false);
        boardGridServiceSpy.getCellLine.and.returnValue([startCell, endCell]);

        service.handleCellClick(
            startCell,
            {
                button: MouseButton.Left,
                preventDefault: jasmine.createSpy('preventDefault'),
            } as unknown as MouseEvent,
            grid,
        );
        service.handleCellMouseEnter(endCell, grid);

        expect(objectItem.apply).toHaveBeenCalledTimes(1);
        expect(objectItem.apply).toHaveBeenCalledWith(startCell);
    });

    it('should place sanctuary only if the position is valid for the sanctuary', () => {
        const grid = new Grid(Size.Small);
        const cell = grid.cells[1][1];
        const sanctuaryItem = jasmine.createSpyObj('sanctuaryItem', ['apply'], { texture: ObjectTexture.SanctuaryAttack });
        selectorServiceSpy.getActiveItem.and.returnValue(sanctuaryItem);
        selectorServiceSpy.isValidSanctuaryPosition.and.returnValue(false);

        service.handleCellClick(
            cell,
            {
                button: MouseButton.Left,
                preventDefault: jasmine.createSpy('preventDefault'),
            } as unknown as MouseEvent,
            grid,
        );

        expect(sanctuaryItem.apply).not.toHaveBeenCalled();

        selectorServiceSpy.isValidSanctuaryPosition.and.returnValue(true);

        service.handleCellClick(
            cell,
            {
                button: MouseButton.Left,
                preventDefault: jasmine.createSpy('preventDefault'),
            } as unknown as MouseEvent,
            grid,
        );

        expect(sanctuaryItem.apply).toHaveBeenCalledWith(cell);
    });

    it('should not place a spawn on a cell that is under a sanctuary', () => {
        const grid = new Grid(Size.Small);
        const sanctuary = new SelectorObject(
            'assets/objects/sanctuary-health.png',
            ObjectTexture.SanctuaryHealth,
            'Sanctuary Health',
            '',
            Size.Small,
        );

        sanctuary.apply(grid.cells[1][1]);
        const coveredTile = grid.cells[2][2];
        const spawnItem = jasmine.createSpyObj('spawnItem', ['apply'], { texture: SPAWN });

        selectorServiceSpy.getActiveItem.and.returnValue(spawnItem);

        service.handleCellClick(
            coveredTile,
            {
                button: MouseButton.Left,
                preventDefault: jasmine.createSpy('preventDefault'),
            } as unknown as MouseEvent,
            grid,
        );

        expect(spawnItem.apply).not.toHaveBeenCalled();
    });
});
