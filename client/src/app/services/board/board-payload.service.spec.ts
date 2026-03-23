import { TestBed } from '@angular/core/testing';
import { Cell } from '@app/classes/cell';
import { Grid, SIZES } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { BoardPayloadService } from './board-payload.service';

describe('BoardPayloadService', () => {
    let service: BoardPayloadService;

    const SMALL_SIZE_ID = SIZES.get(Size.Small) ?? 0;
    const TILE_ID_WALL = 3;
    const SPAWN_MARKER_RECTANGLES_COUNT = 4;
    const PREVIEW_IMAGE_SCALE = 8;
    const SPAWN_OUTER_OFFSET = 1;
    const SPAWN_INNER_OFFSET = 3;
    const SPAWN_OUTER_SIZE = 6;
    const SPAWN_INNER_SIZE = 2;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(BoardPayloadService);
    });

    const createBoard = (): Board => ({
        name: 'Board',
        description: 'Desc',
        size: Size.Small,
        mode: GameMode.Classic,
        grid: new Grid(Size.Small),
    });

    const setTexture = (grid: Grid, x: number, y: number, texture: string) => {
        grid.cells[y][x].updateTexture(texture);
    };

    const setSpawn = (grid: Grid, x: number, y: number) => {
        grid.cells[y][x].object = { texture: SPAWN } as unknown as Cell['object'];
    };

    it('boardToPayload should make the create game payload and preview image', () => {
        const board = createBoard();
        setTexture(board.grid, 0, 0, 'wall');
        setTexture(board.grid, 1, 0, 'water');
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);

        const ctx = { fillStyle: '', fillRect: jasmine.createSpy('fillRect') } as unknown as CanvasRenderingContext2D;
        const canvas = {
            width: 0,
            height: 0,
            getContext: jasmine.createSpy('getContext').and.returnValue(ctx),
            toDataURL: jasmine.createSpy('toDataURL').and.returnValue('image/png'),
        } as unknown as HTMLCanvasElement;
        spyOn(document, 'createElement').and.returnValue(canvas);

        const payload = service.boardToPayload(board);

        expect(payload.size).toBe(SMALL_SIZE_ID);
        expect(payload.mode).toBe(1);
        expect(payload.grid[0][0]).toBe(TILE_ID_WALL);
        expect(payload.objects.spawn.length).toBe(2);
        expect(payload.objects.spawn).toEqual([
            { row: 0, col: 0 },
            { row: 1, col: 0 },
        ]);
        expect(payload.previewImage).toBe('image/png');
        expect(ctx.fillRect).toHaveBeenCalledTimes(SMALL_SIZE_ID * SMALL_SIZE_ID + SPAWN_MARKER_RECTANGLES_COUNT);
        expect(ctx.fillRect).toHaveBeenCalledWith(
            PREVIEW_IMAGE_SCALE + SPAWN_OUTER_OFFSET,
            SPAWN_OUTER_OFFSET,
            SPAWN_OUTER_SIZE,
            SPAWN_OUTER_SIZE,
        );
        expect(ctx.fillRect).toHaveBeenCalledWith(
            PREVIEW_IMAGE_SCALE + SPAWN_INNER_OFFSET,
            SPAWN_INNER_OFFSET,
            SPAWN_INNER_SIZE,
            SPAWN_INNER_SIZE,
        );
    });
});
