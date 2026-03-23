import { TestBed } from '@angular/core/testing';
import { SIZES } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { BoardConfigService } from './board-config.service';

describe('BoardConfigService', () => {
    let service: BoardConfigService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(BoardConfigService);
    });

    it('createBoard should use the current config', () => {
        const board = service.createBoard();
        const expectedSize = SIZES.get(Size.Small) ?? 0;

        expect(board.size).toBe(Size.Small);
        expect(board.mode).toBe(GameMode.Classic);
        expect(board.grid.cells.length).toBe(expectedSize);
    });

    it('setConfig should update config and sessionStorage', () => {
        const spy = spyOn(sessionStorage, 'setItem');

        service.setConfig(GameMode.Ctf, Size.Medium);

        expect(service.getConfig()).toEqual({ mode: GameMode.Ctf, size: Size.Medium });
        expect(spy).toHaveBeenCalledWith('mode', GameMode.Ctf);
        expect(spy).toHaveBeenCalledWith('size', Size.Medium);
    });
});
