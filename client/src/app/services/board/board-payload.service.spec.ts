import { TestBed } from '@angular/core/testing';
import { Cell } from '@app/classes/cell';
import { Grid, SIZES } from '@app/classes/grid';
import { PREVIEW_IMAGE_SCALE, PREVIEW_OBJECT_SIZE_RATIO, SPAWN } from '@app/constants/board-mapping.constants';
import { GameMode, ObjectTexture, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { BoardPayloadService } from './board-payload.service';

interface LoadImageCapableService {
    loadImage(path: string): Promise<HTMLImageElement>;
}

describe('BoardPayloadService', () => {
    let service: BoardPayloadService;

    const SMALL_SIZE_ID = SIZES.get(Size.Small) ?? 0;
    const TILE_ID_WALL = 3;
    const SECOND_TILE_X = PREVIEW_IMAGE_SCALE;
    const THIRD_TILE_X = PREVIEW_IMAGE_SCALE * 2;
    const FOURTH_TILE_INDEX = 4;
    const FIFTH_TILE_Y = PREVIEW_IMAGE_SCALE * FOURTH_TILE_INDEX;
    const SPAWN_SIZE = PREVIEW_IMAGE_SCALE * PREVIEW_OBJECT_SIZE_RATIO;
    const SPAWN_OFFSET = (PREVIEW_IMAGE_SCALE - SPAWN_SIZE) / 2;
    const SPAWN_GRID_ROW = FOURTH_TILE_INDEX;
    const SPAWN_GRID_COLUMN = 2;
    const SANCTUARY_PREVIEW_SIZE = PREVIEW_IMAGE_SCALE * 2;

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

    const setAttackSanctuary = (grid: Grid, x: number, y: number) => {
        grid.cells[y][x].object = { texture: ObjectTexture.SanctuaryAttack } as unknown as Cell['object'];
    };

    it('boardToPayload should make the create game payload and preview image with board textures', async () => {
        const board = createBoard();
        setTexture(board.grid, 0, 0, 'wall');
        setTexture(board.grid, 1, 0, 'water');
        setSpawn(board.grid, 0, 0);
        setSpawn(board.grid, 1, 0);
        setAttackSanctuary(board.grid, 2, 2);

        const previewCanvas = document.createElement('canvas');
        const drawImage = jasmine.createSpy('drawImage');
        const previewContext = { drawImage, imageSmoothingEnabled: true } as unknown as CanvasRenderingContext2D;
        spyOn(previewCanvas, 'getContext').and.returnValue(previewContext);
        spyOn(previewCanvas, 'toDataURL').and.returnValue('data:image/png;base64,preview');

        const originalCreateElement = document.createElement.bind(document);
        spyOn(document, 'createElement').and.callFake((tagName: string): HTMLElement => {
            if (tagName.toLowerCase() === 'canvas') {
                return previewCanvas;
            }
            return originalCreateElement(tagName);
        });

        const loadImageSpy = spyOn(service as unknown as LoadImageCapableService, 'loadImage').and.callFake(
            async (path: string) => ({ src: path } as HTMLImageElement),
        );

        const payload = await service.boardToPayload(board);

        expect(payload.size).toBe(SMALL_SIZE_ID);
        expect(payload.mode).toBe(1);
        expect(payload.isHidden).toBeTrue();
        expect(payload.grid[0][0]).toBe(TILE_ID_WALL);
        expect(payload.objects.spawn.length).toBe(2);
        expect(payload.objects.spawn).toEqual([
            { row: 0, col: 0 },
            { row: 1, col: 0 },
        ]);
        expect(payload.objects.attackSanctuaries).toEqual([{ row: 2, col: 2 }]);
        expect(payload.previewImage).toBe('data:image/png;base64,preview');
        expect(loadImageSpy).toHaveBeenCalledWith('assets/tiles/base.png');
        expect(loadImageSpy).toHaveBeenCalledWith('assets/tiles/wall.png');
        expect(loadImageSpy).toHaveBeenCalledWith('assets/tiles/water.png');
        expect(loadImageSpy).toHaveBeenCalledWith('assets/objects/spawn.png');
        expect(loadImageSpy).toHaveBeenCalledWith('assets/objects/sanctuary-attack.png');
        expect(drawImage).toHaveBeenCalledWith(
            jasmine.objectContaining({ src: 'assets/tiles/wall.png' }),
            0,
            0,
            PREVIEW_IMAGE_SCALE,
            PREVIEW_IMAGE_SCALE,
        );
        expect(drawImage).toHaveBeenCalledWith(
            jasmine.objectContaining({ src: 'assets/tiles/water.png' }),
            SECOND_TILE_X,
            0,
            PREVIEW_IMAGE_SCALE,
            PREVIEW_IMAGE_SCALE,
        );
        expect(drawImage).toHaveBeenCalledWith(
            jasmine.objectContaining({ src: 'assets/objects/spawn.png' }),
            SPAWN_OFFSET,
            SPAWN_OFFSET,
            SPAWN_SIZE,
            SPAWN_SIZE,
        );
        expect(drawImage).toHaveBeenCalledWith(
            jasmine.objectContaining({ src: 'assets/objects/spawn.png' }),
            SECOND_TILE_X + SPAWN_OFFSET,
            SPAWN_OFFSET,
            SPAWN_SIZE,
            SPAWN_SIZE,
        );
        expect(drawImage).toHaveBeenCalledWith(
            jasmine.objectContaining({ src: 'assets/objects/sanctuary-attack.png' }),
            THIRD_TILE_X,
            THIRD_TILE_X,
            SANCTUARY_PREVIEW_SIZE,
            SANCTUARY_PREVIEW_SIZE,
        );
    });

    it('boardToPayload should keep spawn coordinates aligned with the editor grid and preview image', async () => {
        const board = createBoard();
        setSpawn(board.grid, SPAWN_GRID_COLUMN, SPAWN_GRID_ROW);

        const previewCanvas = document.createElement('canvas');
        const drawImage = jasmine.createSpy('drawImage');
        const previewContext = { drawImage, imageSmoothingEnabled: true } as unknown as CanvasRenderingContext2D;
        spyOn(previewCanvas, 'getContext').and.returnValue(previewContext);
        spyOn(previewCanvas, 'toDataURL').and.returnValue('data:image/png;base64,preview');

        const originalCreateElement = document.createElement.bind(document);
        spyOn(document, 'createElement').and.callFake((tagName: string): HTMLElement => {
            if (tagName.toLowerCase() === 'canvas') {
                return previewCanvas;
            }
            return originalCreateElement(tagName);
        });

        spyOn(service as unknown as LoadImageCapableService, 'loadImage').and.callFake(
            async (path: string) => ({ src: path } as HTMLImageElement),
        );

        const payload = await service.boardToPayload(board);

        expect(payload.objects.spawn).toEqual([{ row: SPAWN_GRID_COLUMN, col: SPAWN_GRID_ROW }]);
        expect(drawImage).toHaveBeenCalledWith(
            jasmine.objectContaining({ src: 'assets/objects/spawn.png' }),
            THIRD_TILE_X + SPAWN_OFFSET,
            FIFTH_TILE_Y + SPAWN_OFFSET,
            SPAWN_SIZE,
            SPAWN_SIZE,
        );
    });

    it('boardToPayload should fall back to an inline svg preview when image assets cannot be loaded', async () => {
        const board = createBoard();
        setTexture(board.grid, 0, 0, 'wall');
        setSpawn(board.grid, 0, 0);

        spyOn(service as unknown as LoadImageCapableService, 'loadImage').and.callFake(async () => {
            throw new Error('missing asset');
        });

        const payload = await service.boardToPayload(board);

        expect(payload.previewImage.startsWith('data:image/svg+xml;charset=UTF-8,')).toBeTrue();
        const decodedSvg = decodeURIComponent(payload.previewImage.replace('data:image/svg+xml;charset=UTF-8,', ''));
        expect(decodedSvg).toContain('<rect');
        expect(decodedSvg).toContain('<circle');
        expect(decodedSvg).not.toContain('<image');
    });

    it('boardToPayload should fall back to an inline svg preview when image assets cannot be loaded', async () => {
        const board = createBoard();
        setTexture(board.grid, 0, 0, 'wall');
        setSpawn(board.grid, 0, 0);

        spyOn(service as unknown as LoadImageCapableService, 'loadImage').and.callFake(async () => {
            throw new Error('missing asset');
        });

        const payload = await service.boardToPayload(board);

        expect(payload.previewImage.startsWith('data:image/svg+xml;charset=UTF-8,')).toBeTrue();
        const decodedSvg = decodeURIComponent(payload.previewImage.replace('data:image/svg+xml;charset=UTF-8,', ''));
        expect(decodedSvg).toContain('<rect');
        expect(decodedSvg).toContain('<circle');
        expect(decodedSvg).not.toContain('<image');
    });
});
