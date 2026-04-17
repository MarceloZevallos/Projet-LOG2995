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

    it('apply should place a closed door by default on non-door terrain', () => {
        const cell = new Cell(0, 0);
        cell.updateTexture('base');
        const doorTile = new SelectorTile('assets/tiles/door-closed.png', 'door-closed', 'Door', 'Door');

        doorTile.apply(cell);

        expect(cell.texture).toBe('door-closed');
    });

    it('apply should toggle door state when placing a door on an existing closed door', () => {
        const cell = new Cell(0, 0);
        cell.updateTexture('door-closed');
        const doorTile = new SelectorTile('assets/tiles/door-closed.png', 'door-closed', 'Door', 'Door');

        doorTile.apply(cell);

        expect(cell.texture).toBe('door-opened');
    });

    it('apply should toggle door state when placing a door on an existing opened door', () => {
        const cell = new Cell(0, 0);
        cell.updateTexture('door-opened');
        const doorTile = new SelectorTile('assets/tiles/door-closed.png', 'door-closed', 'Door', 'Door');

        doorTile.apply(cell);

        expect(cell.texture).toBe('door-closed');
    });
});
