import { TestBed } from '@angular/core/testing';
import { Grid } from '@app/classes/grid';
import {
    OBJECT_NAMES_ENGLISH,
    OBJECT_NAMES_FRENCH,
    TILE_DESCRIPTIONS,
    TILE_NAMES_ENGLISH,
    TILE_NAMES_FRENCH,
} from '@app/constants/consts';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { SelectorService } from '@app/services/selector.service';
import { GameObjects } from '@common/game';

describe('SelectorService', () => {
    let service: SelectorService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(SelectorService);
    });

    it('initItems should create tiles and objects', () => {
        service.initItems('Small');

        expect(service.tiles.length).toBe(TILE_NAMES_ENGLISH.length);
        expect(service.objects.length).toBe(OBJECT_NAMES_ENGLISH.length);

        const tile = service.tiles[0];
        expect(tile.path).toBe(`/assets/tiles/${TILE_NAMES_ENGLISH[0]}.png`);
        expect(tile.texture).toBe(TILE_NAMES_ENGLISH[0]);
        expect(tile.textureDisplay).toBe(TILE_NAMES_FRENCH[0]);
        expect(tile.description).toBe(TILE_DESCRIPTIONS[0]);

        const obj = service.objects[0];
        expect(obj.path).toBe(`/assets/objects/${OBJECT_NAMES_ENGLISH[0]}.png`);
        expect(obj.texture).toBe(OBJECT_NAMES_ENGLISH[0]);
        expect(obj.textureDisplay).toBe(OBJECT_NAMES_FRENCH[0]);
    });

    it('deactivateItems to deactivate active item', () => {
        service.initItems('Small');
        service.tiles[0].isActive = true;
        service.objects[0].isActive = true;

        service.deactivateItems();

        expect(service.tiles.every(tile => !tile.isActive)).toBeTrue();
        expect(service.objects.every(obj => !obj.isActive)).toBeTrue();
    });

    it('getActiveItem should return tile when a certain tile is selected', () => {
        service.initItems('Small');
        service.tiles[0].isActive = true;

        const active = service.getActiveItem();
        expect(active).toBe(service.tiles[0]);
    });

    it('getActiveItem should return null when no items are active', () => {
        service.initItems('Small');

        const active = service.getActiveItem();
        expect(active).toBeNull();
    });

    it('reset should deactivate all items', () => {
        service.initItems('Small');
        service.tiles[0].isActive = true;
        const spy = spyOn(service, 'deactivateItems').and.callThrough();

        service.reset();

        expect(spy).toHaveBeenCalled();
        expect(service.tiles[0].isActive).toBeFalse();
    });

    it('initItemsEdit should apply objects from game input', () => {
        const board: Board = {
            name: 'Test',
            description: 'Test',
            size: 'Small',
            mode: 'classic',
            grid: new Grid('Small'),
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
