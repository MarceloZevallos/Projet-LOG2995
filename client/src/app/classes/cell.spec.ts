import { SPAWN } from '@app/interfaces/board-payload';
import { Size } from '@app/constants/board.constants';
import { Cell } from './cell';
import { SelectorObject } from './selector-object';

describe('Cell', () => {
    const Y_POSITION = 3;

    beforeEach(() => {
        Cell.resetNextId();
    });

    it('should initialize with right values', () => {
        const cell = new Cell(2, Y_POSITION);
        expect(cell.id).toBe(0);
        expect(cell.texture).toBe('base');
        expect(cell.path).toBe('assets/tiles/base.png');
        expect(cell.position).toEqual({ x: 2, y: Y_POSITION });
        expect(cell.object).toBeNull();
        expect(cell.objectPath).toBeNull();
        expect(cell.visited).toBeFalse();
        expect(cell.avatarAnimation).toBeNull();
    });

    it('updateTexture should update texture', () => {
        const cell = new Cell(0, 0);
        cell.updateTexture('water');
        expect(cell.texture).toBe('water');
        expect(cell.path).toBe('assets/tiles/water.png');
    });

    it('updateObject should update object ', () => {
        const cell = new Cell(0, 0);
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        cell.updateObject(obj);
        expect(cell.object).toBe(obj);
        expect(cell.objectPath).toBe('assets/objects/spawn.png');
    });

    it('resetObject should clear object and remove one placed amount', () => {
        const cell = new Cell(0, 0);
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);
        obj.placedAmount = 1;
        cell.updateObject(obj);
        cell.resetObject();
        expect(cell.object).toBeNull();
        expect(cell.objectPath).toBeNull();
        expect(obj.placedAmount).toBe(0);
    });

    it('resetTile should go back to base texture', () => {
        const cell = new Cell(0, 0);
        cell.updateTexture('ice');
        cell.resetTile();
        expect(cell.texture).toBe('base');
        expect(cell.path).toBe('assets/tiles/base.png');
    });

    it('placeAvatar should mark the cell as an avatar with an idle animation by default', () => {
        const cell = new Cell(0, 0);

        cell.placeAvatar('assets/avatars/Ares.png');

        expect(cell.isAvatar).toBeTrue();
        expect(cell.avatarPath).toBe('assets/avatars/Ares.png');
        expect(cell.objectPath).toBeNull();
        expect(cell.avatarAnimation).toBe('idle');
    });

    it('placeAvatar should preserve the underlying object path for spawn cells', () => {
        const cell = new Cell(0, 0);
        const obj = new SelectorObject('assets/objects/spawn.png', SPAWN, 'Spawn', 'Spawn', Size.Small);

        cell.updateObject(obj);
        cell.placeAvatar('assets/avatars/Ares.png');

        expect(cell.objectPath).toBe('assets/objects/spawn.png');
        expect(cell.avatarPath).toBe('assets/avatars/Ares.png');
        expect(cell.isAvatar).toBeTrue();
    });
});
