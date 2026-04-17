import { ObjectTexture, Size } from '@app/constants/board.constants';
import { SPAWN } from '@app/interfaces/board-payload';
import { Cell } from './cell';
import { SelectorObject } from './selector-object';

const LARGE_SANCTUARY_COUNT = 4;
const COORD_THREE = 3;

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

    it('should set sanctuary max amount based on board size', () => {
        const small = new SelectorObject(
            'assets/objects/sanctuary-attack.png',
            ObjectTexture.SanctuaryAttack,
            'Sanctuary Attack',
            '',
            Size.Small,
        );
        const medium = new SelectorObject(
            'assets/objects/sanctuary-attack.png',
            ObjectTexture.SanctuaryAttack,
            'Sanctuary Attack',
            '',
            Size.Medium,
        );
        const large = new SelectorObject(
            'assets/objects/sanctuary-attack.png',
            ObjectTexture.SanctuaryAttack,
            'Sanctuary Attack',
            '',
            Size.Large,
        );

        expect(small.maxAmount).toBe(1);
        expect(medium.maxAmount).toBe(2);
        expect(large.maxAmount).toBe(LARGE_SANCTUARY_COUNT);
    });

    it('apply should use the clicked tile as the one to hold sanctuary', () => {
        const sanctuary = new SelectorObject(
            'assets/objects/sanctuary-health.png',
            ObjectTexture.SanctuaryHealth,
            'Sanctuary Health',
            '',
            Size.Small,
        );
        const sanctCell = new Cell(2, COORD_THREE);

        sanctuary.apply(sanctCell);

        expect(sanctCell.object).toBe(sanctuary);
    });
});
