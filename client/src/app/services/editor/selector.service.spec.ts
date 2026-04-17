import { TestBed } from '@angular/core/testing';
import { Grid } from '@app/classes/grid';
import { DOOR_CLOSED } from '@app/constants/board-mapping.constants';
import { GameMode as BoardGameMode, ObjectTexture, Size } from '@app/constants/board.constants';
import { OBJECT_DEFINITIONS, TILE_DEFINITIONS } from '@app/constants/editor-palette.constants';
import { Board } from '@app/interfaces/board';
import { SPAWN } from '@app/interfaces/board-payload';
import { SelectorService } from '@app/services/editor/selector.service';
import { GameObjects } from '@common/game';
import { GameMode as PartyGameMode } from '@common/party';

describe('SelectorService', () => {
    let service: SelectorService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(SelectorService);
    });

    it('initItems should create tiles and objects', () => {
        service.initItems(Size.Small, PartyGameMode.Ctf);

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

    it('initItems should expose the flag only in CTF mode', () => {
        service.initItems(Size.Small, PartyGameMode.Classic);
        const classicHasFlag = service.objects.some((objectItem) => objectItem.texture === ObjectTexture.Flag);

        service.initItems(Size.Small, PartyGameMode.Ctf);
        const ctfHasFlag = service.objects.some((objectItem) => objectItem.texture === ObjectTexture.Flag);

        expect(classicHasFlag).toBeFalse();
        expect(ctfHasFlag).toBeTrue();
    });

    it('deactivateItems to deactivate active item', () => {
        service.initItems(Size.Small, PartyGameMode.Classic);
        service.tiles[0].isActive = true;
        service.objects[0].isActive = true;

        service.deactivateItems();

        expect(service.tiles.every(tile => !tile.isActive)).toBeTrue();
        expect(service.objects.every(obj => !obj.isActive)).toBeTrue();
    });

    it('getActiveItem should return tile when a certain tile is selected', () => {
        service.initItems(Size.Small, PartyGameMode.Classic);
        service.tiles[0].isActive = true;

        const active = service.getActiveItem();
        expect(active).toBe(service.tiles[0]);
    });

    it('getActiveItem should return null when no items are active', () => {
        service.initItems(Size.Small, PartyGameMode.Classic);

        const active = service.getActiveItem();
        expect(active).toBeNull();
    });

    it('initItemsEdit should apply objects from game input', () => {
        const board: Board = {
            name: 'Test',
            description: 'Test',
            size: Size.Small,
            mode: BoardGameMode.Classic,
            grid: new Grid(Size.Small),
        };
        const gameObjects: GameObjects = {
            [SPAWN]: [{ row: 2, col: 1 }],
            attackSanctuaries: [],
            healthSanctuaries: [],
        };

        service.initItemsEdit(board, gameObjects, PartyGameMode.Classic);

        const cell = board.grid.cells[1][2];
        expect(cell.object?.texture).toBe(SPAWN);
        const spawnObject = service.objects.find(obj => obj.texture === SPAWN);
        expect(spawnObject?.placedAmount).toBe(1);
    });

    it('isValidSanctuaryPosition should reject placements on the last row or column', () => {
        const grid = new Grid(Size.Small);
        const edgeCell = grid.cells[0][grid.cells.length - 1];

        const isValid = service.isValidSanctuaryPosition(edgeCell, grid);

        expect(isValid).toBeFalse();
    });

    it('isValidSanctuaryPosition should reject placements when blocked by non-terrain or object', () => {
        const grid = new Grid(Size.Small);
        const candidate = grid.cells[1][1];
        grid.cells[1][2].updateTexture(DOOR_CLOSED);

        const isValid = service.isValidSanctuaryPosition(candidate, grid);

        expect(isValid).toBeFalse();
    });

    it('isValidSanctuaryPosition should return true for an empty terrain square', () => {
        const grid = new Grid(Size.Small);
        const candidate = grid.cells[2][2];
        const isValid = service.isValidSanctuaryPosition(candidate, grid);

        expect(isValid).toBeTrue();
    });

    it('isValidSanctuaryPosition should return false for placing over an existing sanctuary', () => {
        service.initItems(Size.Small, PartyGameMode.Classic);
        const grid = new Grid(Size.Small);
        const sanctuary = service.objects.find((objectItem) => objectItem.texture === ObjectTexture.SanctuaryAttack);
        expect(sanctuary).toBeDefined();
        if (!sanctuary) return;

        sanctuary.apply(grid.cells[1][1]);
        const overlappingAnchor = grid.cells[2][2];
        const isValid = service.isValidSanctuaryPosition(overlappingAnchor, grid);
        expect(isValid).toBeFalse();
    });

    it('removeSanctuary should remove a sanctuary anchor when clicking inside its 2x2 footprint', () => {
        service.initItems(Size.Small, PartyGameMode.Classic);
        const grid = new Grid(Size.Small);
        const sanctuary = service.objects.find((objectItem) => objectItem.texture === ObjectTexture.SanctuaryAttack);
        expect(sanctuary).toBeDefined();
        if (!sanctuary) return;

        const sanctuaryAnchor = grid.cells[1][1];
        sanctuary.apply(sanctuaryAnchor);
        expect(sanctuaryAnchor.object?.texture).toBe(ObjectTexture.SanctuaryAttack);

        const coveredCell = grid.cells[2][2];
        service.removeSanctuary(coveredCell, grid);

        expect(sanctuaryAnchor.object).toBeNull();
    });

    it('removeSanctuary should remove a sanctuary anchor when clicking directly on the anchor tile', () => {
        service.initItems(Size.Small, PartyGameMode.Classic);
        const grid = new Grid(Size.Small);
        const sanctuary = service.objects.find((objectItem) => objectItem.texture === ObjectTexture.SanctuaryHealth);
        expect(sanctuary).toBeDefined();
        if (!sanctuary) return;

        const sanctuaryAnchor = grid.cells[1][1];
        sanctuary.apply(sanctuaryAnchor);
        expect(sanctuaryAnchor.object?.texture).toBe(ObjectTexture.SanctuaryHealth);

        service.removeSanctuary(sanctuaryAnchor, grid);

        expect(sanctuaryAnchor.object).toBeNull();
    });
});
