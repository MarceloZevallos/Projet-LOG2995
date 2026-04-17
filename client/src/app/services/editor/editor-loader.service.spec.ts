import { TestBed } from '@angular/core/testing';
import { Grid } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { BoardConfigService } from '@app/services/board/board-config.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { GameObjects } from '@common/game';
import { EditorLoaderService } from './editor-loader.service';
import { SelectorService } from './selector.service';

describe('EditorLoaderService', () => {
    let service: EditorLoaderService;
    let boardConfigServiceMock: {
        getConfig: jasmine.Spy;
        setConfig: jasmine.Spy;
        createBoard: jasmine.Spy;
    };
    let editBoardServiceMock: {
        boardId: string | undefined;
        getBoard: jasmine.Spy;
        getObjects: jasmine.Spy;
    };
    let selectorServiceMock: {
        initItems: jasmine.Spy;
        initItemsEdit: jasmine.Spy;
    };
    let mode: GameMode;
    let size: Size;

    const EMPTY_OBJECTS: GameObjects = {
        spawn: [],
        flag: [],
        attackSanctuaries: [],
        healthSanctuaries: [],
    };

    beforeEach(() => {
        mode = GameMode.Classic;
        size = Size.Small;

        boardConfigServiceMock = {
            getConfig: jasmine.createSpy('getConfig').and.callFake(() => ({ mode, size })),
            setConfig: jasmine.createSpy('setConfig').and.callFake((nextMode: GameMode, nextSize: Size) => {
                mode = nextMode;
                size = nextSize;
            }),
            createBoard: jasmine.createSpy('createBoard').and.callFake(() => createBoard(mode, size)),
        };

        editBoardServiceMock = {
            boardId: undefined,
            getBoard: jasmine.createSpy('getBoard').and.returnValue(Promise.resolve(null)),
            getObjects: jasmine.createSpy('getObjects').and.returnValue(EMPTY_OBJECTS),
        };

        selectorServiceMock = {
            initItems: jasmine.createSpy('initItems'),
            initItemsEdit: jasmine.createSpy('initItemsEdit'),
        };

        TestBed.configureTestingModule({
            providers: [
                EditorLoaderService,
                { provide: BoardConfigService, useValue: boardConfigServiceMock },
                { provide: EditBoardService, useValue: editBoardServiceMock },
                { provide: SelectorService, useValue: selectorServiceMock },
            ],
        });

        service = TestBed.inject(EditorLoaderService);
    });

    it('loadBoard should initialize selector with restored session mode when config is default', async () => {
        spyOn(sessionStorage, 'getItem').and.callFake((key: string) => {
            if (key === 'mode') return GameMode.Ctf;
            if (key === 'size') return Size.Medium;
            return null;
        });

        const result = await service.loadBoard(undefined);

        expect(result.board.mode).toBe(GameMode.Ctf);
        expect(result.board.size).toBe(Size.Medium);
        expect(selectorServiceMock.initItems).toHaveBeenCalledOnceWith(Size.Medium, GameMode.Ctf);
    });

    it('loadBoard should use loaded board mode for selector init when editing an existing map', async () => {
        mode = GameMode.Ctf;
        size = Size.Medium;
        const loadedBoard = createBoard(GameMode.Classic, Size.Large);
        editBoardServiceMock.getBoard.and.returnValue(Promise.resolve(loadedBoard));
        editBoardServiceMock.getObjects.and.returnValue(EMPTY_OBJECTS);

        await service.loadBoard('board-1');

        expect(selectorServiceMock.initItemsEdit).toHaveBeenCalledOnceWith(loadedBoard, EMPTY_OBJECTS, GameMode.Classic);
        expect(boardConfigServiceMock.setConfig).toHaveBeenCalledWith(GameMode.Classic, Size.Large);
    });

    it('resetBoard should use loaded board mode for selector init when resetting an existing map', async () => {
        mode = GameMode.Classic;
        size = Size.Small;
        const loadedBoard = createBoard(GameMode.Ctf, Size.Medium);
        editBoardServiceMock.getBoard.and.returnValue(Promise.resolve(loadedBoard));
        editBoardServiceMock.getObjects.and.returnValue(EMPTY_OBJECTS);

        await service.resetBoard('board-2');

        expect(selectorServiceMock.initItemsEdit).toHaveBeenCalledOnceWith(loadedBoard, EMPTY_OBJECTS, GameMode.Ctf);
        expect(boardConfigServiceMock.setConfig).toHaveBeenCalledWith(GameMode.Ctf, Size.Medium);
    });
});

function createBoard(mode: GameMode, size: Size): Board {
    return {
        name: '',
        description: '',
        mode,
        size,
        grid: new Grid(size),
    };
}
