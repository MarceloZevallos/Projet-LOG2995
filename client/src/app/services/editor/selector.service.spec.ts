import { TestBed } from '@angular/core/testing';
import { Grid } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { OBJECT_DEFINITIONS, TILE_DEFINITIONS } from '@app/constants/editor-palette.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { SelectorService } from '@app/services/editor/selector.service';
import { GameObjects } from '@common/game';

describe('SelectorService', () => {
    let service: SelectorService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(SelectorService);
    });

    it('initItems should create tiles and objects', () => {
        service.initItems(Size.Small);

        expect(service.tiles.length).toBe(TILE_DEFINITIONS.length);
        expect(service.objects.length).toBe(OBJECT_DEFINITIONS.length);

        const tile = service.tiles[0];
        expect(tile.path).toBe(`assets/tiles/${TILE_DEFINITIONS[0].texture}.png`);
        expect(tile.texture).toBe(TILE_DEFINITIONS[0].texture);
        expect(tile.textureDisplay).toBe(TILE_DEFINITIONS[0].textureDisplay);
        expect(tile.description).toBe(TILE_DEFINITIONS[0].description);

        const obj = service.objects[0];
        expect(obj.path).toBe(`assets/objects/${OBJECT_DEFINITIONS[0].texture}.png`);
        expect(obj.texture).toBe(OBJECT_DEFINITIONS[0].texture);
        expect(obj.textureDisplay).toBe(OBJECT_DEFINITIONS[0].textureDisplay);
    });

    it('deactivateItems to deactivate active item', () => {
        service.initItems(Size.Small);
        service.tiles[0].isActive = true;
        service.objects[0].isActive = true;

        service.deactivateItems();

        expect(service.tiles.every(tile => !tile.isActive)).toBeTrue();
        expect(service.objects.every(obj => !obj.isActive)).toBeTrue();
    });

    it('getActiveItem should return tile when a certain tile is selected', () => {
        service.initItems(Size.Small);
        service.tiles[0].isActive = true;

        const active = service.getActiveItem();
        expect(active).toBe(service.tiles[0]);
    });

    it('getActiveItem should return null when no items are active', () => {
        service.initItems(Size.Small);

        const active = service.getActiveItem();
        expect(active).toBeNull();
    });

    it('initItemsEdit should apply objects from game input', () => {
        const board: Board = {
            name: 'Test',
            description: 'Test',
            size: Size.Small,
            mode: GameMode.Classic,
            grid: new Grid(Size.Small),
        };
        const gameObjects: GameObjects = {
            [SPAWN]: [{ row: 2, col: 1 }],
        };

        service.initItemsEdit(board, gameObjects);

        const cell = board.grid.cells[1][2];
        expect(cell.object?.texture).toBe(SPAWN);
        const spawnObject = service.objects.find(obj => obj.texture === SPAWN);
        expect(spawnObject?.placedAmount).toBe(1);
    });
});
