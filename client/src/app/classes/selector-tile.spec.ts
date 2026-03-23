import { SPAWN } from '@app/interfaces/board-payload';
import { Size } from '@app/constants/board.constants';
import { Cell } from './cell';
import { SelectorObject } from './selector-object';
import { SelectorTile } from './selector-tile';

describe('SelectorTile', () => {
    it('should initialize with defaults', () => {
        const tile = new SelectorTile('assets/tiles/base.png', 'base', 'Base', 'Base');
        expect(tile.path).toBe('assets/tiles/base.png');
        expect(tile.texture).toBe('base');
        expect(tile.textureDisplay).toBe('Base');
        expect(tile.description).toBe('Base');
        expect(tile.isActive).toBeFalse();
    });

    it('apply should update texture and keep object on the terrain', () => {
        const cell = new Cell(0, 0);
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        obj.placedAmount = 1;
        cell.updateObject(obj);
        const tile = new SelectorTile('assets/tiles/water.png', 'water', 'Water', 'Water');
        tile.apply(cell);
        expect(cell.texture).toBe('water');
        expect(cell.object).toBe(obj);
        expect(obj.placedAmount).toBe(1);
    });

    it('apply should reset object with wall tiles', () => {
        const cell = new Cell(0, 0);
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        obj.apply(cell);
        const tile = new SelectorTile('assets/tiles/wall.png', 'wall', 'Wall', 'Wall');
        tile.apply(cell);
        expect(cell.object).toBeNull();
        expect(obj.placedAmount).toBe(0);
    });
});
