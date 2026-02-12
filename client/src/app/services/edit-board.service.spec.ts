import { TestBed } from '@angular/core/testing';
import { Grid } from '@app/classes/grid';
import { BoardService } from '@app/services/board.service';
import { EditBoardService } from '@app/services/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';
import { of } from 'rxjs';

describe('EditBoardService', () => {
    let service: EditBoardService;
    let gameServiceSpy: jasmine.SpyObj<GameService>;
    let boardServiceSpy: jasmine.SpyObj<BoardService>;

    const TILE_ID_WALL = 3;

    const game: Game = {
        _id: 'game-1',
        name: 'Test Game',
        description: 'Test Description',
        size: 10,
        mode: 1,
        grid: [[0, 1], [2, TILE_ID_WALL]],
        listIndex: 0,
        deletedAt: undefined,
        isHidden: false,
        lastModified: new Date(0),
        objects: { spawn: [{ row: 1, col: 2 }] },
        previewImage: '',
    };

    beforeEach(() => {
        gameServiceSpy = jasmine.createSpyObj<GameService>('GameService', ['getAllGames']);
        boardServiceSpy = jasmine.createSpyObj<BoardService>('BoardService', ['gameGridToBoardGrid']);

        TestBed.configureTestingModule({
            providers: [
                EditBoardService,
                { provide: GameService, useValue: gameServiceSpy },
                { provide: BoardService, useValue: boardServiceSpy },
            ],
        });
        service = TestBed.inject(EditBoardService);
    });

    it('getBoard should return a board and store objects in variable', async () => {
        service.boardId = 'game-1';
        const grid = new Grid('Small');
        gameServiceSpy.getAllGames.and.returnValue(of([game]));
        boardServiceSpy.gameGridToBoardGrid.and.returnValue(grid);

        const board = await service.getBoard();

        expect(boardServiceSpy.gameGridToBoardGrid).toHaveBeenCalledWith(game.grid, game.size);
        expect(board?.size).toBe('Small');
        expect(board?.mode).toBe('classic');
        expect(service.objects).toEqual(game.objects);
    });

    it('getBoard should return null when id is not existent', async () => {
        service.boardId = 'missing';
        gameServiceSpy.getAllGames.and.returnValue(of([game]));

        const board = await service.getBoard();

        expect(board).toBeNull();
    });

    it('resetId should reset boardId and session storage', () => {
        service.boardId = 'game-1';
        const storageSpy = spyOn(sessionStorage, 'removeItem');

        service.resetId();

        expect(service.boardId).toBeUndefined();
        expect(storageSpy).toHaveBeenCalledWith('id');
    });
});
