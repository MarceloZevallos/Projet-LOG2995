import { SPAWN } from '@app/interfaces/board-payload';
import { Size } from '@app/constants/board.constants';
import { Cell } from './cell';
import { SelectorObject } from './selector-object';

describe('SelectorObject', () => {
    it('should have a maxAmount for spawn texture', () => {
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        expect(obj.maxAmount).toBe(2);
        expect(obj.placedAmount).toBe(0);
        expect(obj.isActive).toBeFalse();
    });

    it('apply should place object add one to placedAmount', () => {
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        const cell = new Cell(0, 0);
        obj.apply(cell);
        expect(cell.object).toBe(obj);
        expect(cell.objectPath).toBe('assets/objects/spawn.png');
        expect(obj.placedAmount).toBe(1);
    });

    it('apply should not apply when at maxAmount', () => {
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        obj.placedAmount = obj.maxAmount;
        const cell = new Cell(0, 0);
        obj.apply(cell);
        expect(cell.object).toBeNull();
        expect(obj.placedAmount).toBe(obj.maxAmount);
    });

    it('apply should not place when cell already has object', () => {
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        const other = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        const cell = new Cell(0, 0);
        cell.updateObject(other);
        obj.apply(cell);
        expect(cell.object).toBe(other);
        expect(obj.placedAmount).toBe(0);
    });

    it('apply should not place on wall tile', () => {
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        const cell = new Cell(0, 0);
        cell.updateTexture('wall');
        obj.apply(cell);
        expect(cell.object).toBeNull();
        expect(obj.placedAmount).toBe(0);
    });
});
