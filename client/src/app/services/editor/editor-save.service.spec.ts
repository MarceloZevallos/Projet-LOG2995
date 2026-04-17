import { HttpErrorResponse } from '@angular/common/http';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Grid } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { BoardPayloadService } from '@app/services/board/board-payload.service';
import { BoardValidationService } from '@app/services/board/board-validation.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { SaveResult } from '@app/services/editor/editor-save.types';
import { Game } from '@common/game';
import { of, throwError } from 'rxjs';
import { EditorSaveService } from './editor-save.service';

describe('EditorSaveService', () => {
    let service: EditorSaveService;
    let gameServiceSpy: jasmine.SpyObj<GameService>;
    let boardValidationServiceSpy: jasmine.SpyObj<BoardValidationService>;
    let boardPayloadServiceSpy: jasmine.SpyObj<BoardPayloadService>;
    let editBoardServiceStub: Pick<EditBoardService, 'boardId'>;

    const board: Board = {
        name: 'Board',
        description: 'Desc',
        size: Size.Small,
        mode: GameMode.Classic,
        grid: new Grid(Size.Small),
    };

    const payload: Partial<Game> = {
        name: board.name,
        description: board.description,
        size: 10,
        mode: 1,
        grid: [[0]],
        objects: {
            spawn: [],
            attackSanctuaries: [],
            healthSanctuaries: [],
        },
        previewImage: 'preview',
    };

    beforeEach(() => {
        gameServiceSpy = jasmine.createSpyObj<GameService>('GameService', ['updateGame', 'createGame']);
        boardValidationServiceSpy = jasmine.createSpyObj<BoardValidationService>('BoardValidationService', ['validateBoard']);
        boardPayloadServiceSpy = jasmine.createSpyObj<BoardPayloadService>('BoardPayloadService', ['boardToPayload']);
        editBoardServiceStub = { boardId: undefined };

        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [
                EditorSaveService,
                { provide: EditBoardService, useValue: editBoardServiceStub },
                { provide: GameService, useValue: gameServiceSpy },
                { provide: BoardValidationService, useValue: boardValidationServiceSpy },
                { provide: BoardPayloadService, useValue: boardPayloadServiceSpy },
            ],
        });

        service = TestBed.inject(EditorSaveService);
        boardValidationServiceSpy.validateBoard.and.returnValue({ isValid: true, message: '' });
        boardPayloadServiceSpy.boardToPayload.and.resolveTo(payload as never);
    });

    it('should replace the edited board id when update recreates a deleted game', async () => {
        const deletedBoardId = 'deleted-id';
        const recreatedBoardId = 'new-id';
        const results: SaveResult[] = [];
        const storageSpy = spyOn(sessionStorage, 'setItem');

        gameServiceSpy.updateGame.and.returnValue(of({
            ...payload,
            _id: recreatedBoardId,
            listIndex: 1,
            isHidden: true,
            lastModified: new Date(),
        } as Game));

        service.saveResult$.subscribe((result) => results.push(result));
        await service.saveBoard(board, deletedBoardId);

        expect(gameServiceSpy.updateGame).toHaveBeenCalledWith(deletedBoardId, payload);
        expect(editBoardServiceStub.boardId).toBe(recreatedBoardId);
        expect(storageSpy).toHaveBeenCalledWith('id', recreatedBoardId);
        expect(results).toEqual([
            {
                success: true,
                message: 'Le jeu original avait ete supprime. Vos modifications ont ete enregistrees comme un nouveau jeu.',
                newBoardId: recreatedBoardId,
            },
        ]);
    });

    it('should show a clear message when a game name already exists', async () => {
        const results: SaveResult[] = [];

        gameServiceSpy.createGame.and.returnValue(
            throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'GAME_NAME_ALREADY_EXISTS' } })),
        );

        service.saveResult$.subscribe((result) => results.push(result));
        await service.saveBoard(board, undefined);

        expect(results).toEqual([
            {
                success: false,
                message: 'Un jeu avec ce nom existe deja. Veuillez choisir un autre nom.',
            },
        ]);
    });

    it('should show a clear message when the edited game no longer exists', async () => {
        const recreatedBoardId = 'recreated-id';
        const results: SaveResult[] = [];
        const storageSpy = spyOn(sessionStorage, 'setItem');

        gameServiceSpy.updateGame.and.returnValue(
            throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'GAME_NOT_FOUND' } })),
        );
        gameServiceSpy.createGame.and.returnValue(of({
            ...payload,
            _id: recreatedBoardId,
            listIndex: 1,
            isHidden: true,
            lastModified: new Date(),
        } as Game));

        service.saveResult$.subscribe((result) => results.push(result));
        await service.saveBoard(board, 'deleted-id');

        expect(gameServiceSpy.createGame).toHaveBeenCalledWith(payload);
        expect(editBoardServiceStub.boardId).toBe(recreatedBoardId);
        expect(storageSpy).toHaveBeenCalledWith('id', recreatedBoardId);
        expect(results).toEqual([
            {
                success: true,
                message: 'Le jeu original avait ete supprime. Vos modifications ont ete enregistrees comme un nouveau jeu.',
                newBoardId: recreatedBoardId,
            },
        ]);
    });

    it('should translate invalid game reasons into a user friendly message', async () => {
        const results: SaveResult[] = [];

        gameServiceSpy.updateGame.and.returnValue(
            throwError(() =>
                new HttpErrorResponse({
                    status: 400,
                    error: { message: 'GAME_INVALID', reasons: [{ code: 'spawn_count' }] },
                }),
            ),
        );

        service.saveResult$.subscribe((result) => results.push(result));
        await service.saveBoard(board, 'board-id');

        expect(results).toEqual([
            {
                success: false,
                message: 'Sauvegarde impossible: le nombre de points de depart est invalide.',
            },
        ]);
    });

    it('should aggregate multiple invalid game reasons into a single readable message', async () => {
        const results: SaveResult[] = [];

        gameServiceSpy.updateGame.and.returnValue(
            throwError(() =>
                new HttpErrorResponse({
                    status: 400,
                    error: {
                        message: 'GAME_INVALID',
                        reasons: [{ code: 'name_required' }, { code: 'grid_terrain_coverage' }],
                    },
                }),
            ),
        );

        service.saveResult$.subscribe((result) => results.push(result));
        await service.saveBoard(board, 'board-id');

        expect(results).toEqual([
            {
                success: false,
                message: 'Sauvegarde impossible:\n'
                    + '- le nom du jeu est obligatoire et ne peut pas contenir seulement des espaces.\n'
                    + '- au moins 50 % de la carte doit etre compose de terrain.',
            },
        ]);
    });

    it('should describe spawn-on-wall errors instead of exposing raw coordinates', async () => {
        const results: SaveResult[] = [];

        gameServiceSpy.updateGame.and.returnValue(
            throwError(() =>
                new HttpErrorResponse({
                    status: 400,
                    error: {
                        message: 'GAME_INVALID',
                        reasons: [{ code: 'spawn_on_wall', detail: '2,4' }],
                    },
                }),
            ),
        );

        service.saveResult$.subscribe((result) => results.push(result));
        await service.saveBoard(board, 'board-id');

        expect(results).toEqual([
            {
                success: false,
                message: 'Sauvegarde impossible: au moins un point de depart est place sur un mur a la position (2,4).',
            },
        ]);
    });

    it('should describe unknown invalid reasons with coordinates instead of exposing raw details', async () => {
        const results: SaveResult[] = [];

        gameServiceSpy.updateGame.and.returnValue(
            throwError(() =>
                new HttpErrorResponse({
                    status: 400,
                    error: {
                        message: 'GAME_INVALID',
                        reasons: [{ code: 'unknown_reason', detail: '2,4' }],
                    },
                }),
            ),
        );

        service.saveResult$.subscribe((result) => results.push(result));
        await service.saveBoard(board, 'board-id');

        expect(results).toEqual([
            {
                success: false,
                message: 'Sauvegarde impossible: une regle de validation a echoue a la position (2,4).',
            },
        ]);
    });

    it('should aggregate local board validation failures before saving', async () => {
        boardValidationServiceSpy.validateBoard.and.returnValue({
            isValid: false,
            message: 'ignored',
            checks: [
                { key: 'spawn-min', label: 'Minimum: 2 points de depart. Actuellement: 0.', isValid: false },
                { key: 'terrain', label: 'Moins de 50% de la carte est en terrain.', isValid: false },
            ],
        });

        const result = await service.saveBoard(board, undefined);

        expect(result).toEqual({
            success: false,
            message: 'Sauvegarde impossible:\n'
                + '- Minimum: 2 points de depart. Actuellement: 0.\n'
                + '- Moins de 50% de la carte est en terrain.',
        });
        expect(gameServiceSpy.createGame).not.toHaveBeenCalled();
    });
});
