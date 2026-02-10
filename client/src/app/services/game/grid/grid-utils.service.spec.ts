import { TestBed } from '@angular/core/testing';
import { GridUtilsService } from '@app/services/game/grid/grid-utils.service';
import { Game } from '@common/game';

describe('GridUtilsService', () => {
    let service: GridUtilsService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(GridUtilsService);
    });

    it('createGrid should return a flattened index array of size n*n', () => {
        const size = 2;
        const expectedLength = size * size;
        const game: Game = {
            name: 'test',
            description: 'test',
            size,
            mode: 1,
            grid: [[]],
            listIndex: 0,
            isHidden: false,
            lastModified: new Date(0),
            objects: { spawn: [] },
            previewImage: '',
        };

        const result = service.createGrid(game);

        const expected = Array.from({ length: expectedLength }, (_, index) => index);
        expect(result).toEqual(expected);
        expect(result.length).toBe(expectedLength);
        expect(result[0]).toBe(0);
        expect(result[expectedLength - 1]).toBe(expectedLength - 1);
    });
});
