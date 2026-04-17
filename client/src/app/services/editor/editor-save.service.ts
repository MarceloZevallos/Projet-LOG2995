import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Board } from '@app/interfaces/board';
import { BoardValidation } from '@app/interfaces/board-validation';
import { BoardPayloadService } from '@app/services/board/board-payload.service';
import { BoardValidationService } from '@app/services/board/board-validation.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';
import { Observable, Subject } from 'rxjs';
import { SaveResult } from './editor-save.types';

interface InvalidReason {
    code: InvalidReasonCode | string;
    detail?: string;
    details?: string;
}

interface SaveErrorResponse {
    message?: string | string[];
    detail?: string;
    error?: string;
    reasons?: InvalidReason[];
}

enum InvalidReasonCode {
    NameRequired = 'name_required',
    DescriptionRequired = 'description_required',
    SizeInvalid = 'size_invalid',
    ModeInvalid = 'mode_invalid',
    GridInvalid = 'grid_invalid',
    SpawnCount = 'spawn_count',
    FlagCount = 'flag_count',
    FlagNotAllowed = 'flag_not_allowed',
    FlagOutOfBounds = 'flag_out_of_bounds',
    FlagOnWall = 'flag_on_wall',
    SanctuaryCount = 'sanctuary_count',
    SanctuaryOutOfBounds = 'sanctuary_out_of_bounds',
    SanctuaryOnInvalidTile = 'sanctuary_on_invalid_tile',
    SanctuaryOverlap = 'sanctuary_overlap',
    SanctuaryNotAccessible = 'sanctuary_not_accessible',
    DoorInvalid = 'door_invalid',
    SpawnOutOfBounds = 'spawn_out_of_bounds',
    GridNotAccessible = 'grid_not_accessible',
    InaccessibleTerrainLegacy = 'INACCESSIBLE_TERRAIN',
    GridTerrainCoverage = 'grid_terrain_coverage',
    TerrainCoverageInsufficientLegacy = 'TERRAIN_COVERAGE_INSUFFICIENT',
    SpawnOnWall = 'spawn_on_wall',
}

const SAVE_SUCCESS_MESSAGE = 'Jeu sauvegarde avec succes!';
const RECREATED_SAVE_SUCCESS_MESSAGE = 'Le jeu original avait ete supprime. Vos modifications ont ete enregistrees comme un nouveau jeu.';
const DUPLICATE_NAME_ERROR_MESSAGE = 'Un jeu avec ce nom existe deja. Veuillez choisir un autre nom.';
const MISSING_GAME_ERROR_MESSAGE = 'Le jeu que vous modifiez n\'existe plus. Retournez a la liste et ouvrez-le de nouveau.';
const SERVER_ERROR_MESSAGE = 'Le serveur a rencontre une erreur lors de la sauvegarde. Verifiez votre connexion et reessayez.';
const NETWORK_ERROR_MESSAGE = 'Impossible de joindre le serveur. Verifiez votre connexion et reessayez.';
const INVALID_GAME_ERROR_MESSAGE = 'Le jeu ne peut pas etre sauvegarde tant que la carte contient des erreurs.';
const PREVIEW_GENERATION_ERROR_MESSAGE = 'Impossible de generer l\'image de previsualisation. Reessayez la sauvegarde.';
const LOCAL_INVALID_GAME_ERROR_PREFIX = 'Sauvegarde impossible';
const INVALID_REASON_MESSAGES = new Map<InvalidReasonCode, string>([
    [InvalidReasonCode.NameRequired, 'le nom du jeu est obligatoire et ne peut pas contenir seulement des espaces.'],
    [InvalidReasonCode.DescriptionRequired, 'la description du jeu est obligatoire et ne peut pas contenir seulement des espaces.'],
    [InvalidReasonCode.SizeInvalid, 'la taille de la carte est invalide.'],
    [InvalidReasonCode.ModeInvalid, 'le mode de jeu est invalide.'],
    [InvalidReasonCode.GridInvalid, 'la grille du jeu est invalide.'],
    [InvalidReasonCode.SpawnCount, 'le nombre de points de depart est invalide.'],
    [InvalidReasonCode.FlagCount, 'le mode CTF exige exactement un drapeau place sur la carte.'],
    [InvalidReasonCode.FlagNotAllowed, 'le drapeau est reserve aux jeux en mode CTF.'],
    [InvalidReasonCode.FlagOutOfBounds, 'le drapeau est place hors de la carte.'],
    [InvalidReasonCode.FlagOnWall, 'le drapeau doit etre place sur une tuile de terrain valide.'],
    [InvalidReasonCode.SanctuaryCount, 'le nombre de sanctuaires est invalide.'],
    [InvalidReasonCode.SanctuaryOutOfBounds, 'au moins un sanctuaire depasse les limites de la carte.'],
    [InvalidReasonCode.SanctuaryOnInvalidTile, 'un sanctuaire doit etre place sur 4 tuiles de terrain libres.'],
    [InvalidReasonCode.SanctuaryOverlap, 'un sanctuaire ne peut pas chevaucher un autre objet.'],
    [InvalidReasonCode.SanctuaryNotAccessible, 'chaque sanctuaire doit avoir au moins une case adjacente atteignable.'],
    [InvalidReasonCode.DoorInvalid, 'chaque porte doit etre entre deux murs sur un axe et sur du terrain sur l autre axe.'],
    [InvalidReasonCode.SpawnOutOfBounds, 'au moins un point de depart est place hors de la carte.'],
    [InvalidReasonCode.GridNotAccessible, 'toutes les tuiles de terrain doivent etre accessibles.'],
    [InvalidReasonCode.InaccessibleTerrainLegacy, 'toutes les tuiles de terrain doivent etre accessibles.'],
    [InvalidReasonCode.GridTerrainCoverage, 'au moins 50 % de la carte doit etre compose de terrain.'],
    [InvalidReasonCode.TerrainCoverageInsufficientLegacy, 'au moins 50 % de la carte doit etre compose de terrain.'],
]);

@Injectable({
    providedIn: 'root',
})
export class EditorSaveService {
    private readonly destroyRef = inject(DestroyRef);
    private readonly gameService = inject(GameService);
    private readonly boardValidationService = inject(BoardValidationService);
    private readonly boardPayloadService = inject(BoardPayloadService);
    private readonly editService = inject(EditBoardService);

    private readonly saveResultSubject = new Subject<SaveResult>();
    saveResult$: Observable<SaveResult> = this.saveResultSubject.asObservable();

    async saveBoard(board: Board, boardId: string | undefined): Promise<SaveResult | null> {
        const validation = this.boardValidationService.validateBoard(board);
        if (!validation.isValid) {
            return {
                success: false,
                message: this.formatLocalValidationError(validation),
            };
        }

        let payload: Partial<Game>;
        try {
            payload = await this.boardPayloadService.boardToPayload(board);
        } catch {
            return {
                success: false,
                message: PREVIEW_GENERATION_ERROR_MESSAGE,
            };
        }

        if (boardId) {
            this.updateBoard(boardId, payload);
        } else {
            this.createBoard(payload);
        }

        return null;
    }

    private updateBoard(boardId: string, payload: Partial<Game>): void {
        this.gameService
            .updateGame(boardId, payload)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (game: Game) => {
                    const newBoardId = game._id;
                    if (newBoardId) {
                        this.editService.boardId = newBoardId;
                        sessionStorage.setItem('id', newBoardId);
                    }
                    this.saveResultSubject.next({
                        success: true,
                        message: this.buildSaveSuccessMessage(boardId, newBoardId),
                        newBoardId,
                    });
                },
                error: (httpError: HttpErrorResponse) => {
                    if (this.shouldRecreateMissingGame(httpError)) {
                        this.createBoard(payload, RECREATED_SAVE_SUCCESS_MESSAGE);
                        return;
                    }

                    this.saveResultSubject.next({
                        success: false,
                        message: this.formatSaveError(httpError),
                    });
                },
            });
    }

    private createBoard(payload: Partial<Game>, successMessage: string = SAVE_SUCCESS_MESSAGE): void {
        this.gameService
            .createGame(payload)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (game: Game) => {
                    const newBoardId = game._id;
                    this.editService.boardId = newBoardId;
                    if (newBoardId) sessionStorage.setItem('id', newBoardId);
                    this.saveResultSubject.next({
                        success: true,
                        message: successMessage,
                        newBoardId,
                    });
                },
                error: (httpError: HttpErrorResponse) => {
                    this.saveResultSubject.next({
                        success: false,
                        message: this.formatSaveError(httpError),
                    });
                },
            });
    }

    private buildSaveSuccessMessage(previousBoardId: string, newBoardId?: string): string {
        if (newBoardId && newBoardId !== previousBoardId) {
            return RECREATED_SAVE_SUCCESS_MESSAGE;
        }
        return SAVE_SUCCESS_MESSAGE;
    }

    private formatSaveError(httpError: HttpErrorResponse): string {
        if (httpError.status === 0) {
            return NETWORK_ERROR_MESSAGE;
        }

        const body = this.readErrorBody(httpError.error);
        const message = this.readMessage(body);
        const messageSpecificError = this.getMessageSpecificError(message, body?.reasons);
        if (messageSpecificError) {
            return messageSpecificError;
        }

        const statusSpecificError = this.getStatusSpecificError(httpError.status, body);
        if (statusSpecificError) {
            return statusSpecificError;
        }

        if (body?.detail) {
            return body.detail;
        }

        const rawError = typeof httpError.error === 'string' ? httpError.error : null;
        const fallbackMessage = message || rawError || `Erreur HTTP ${httpError.status}`;
        return `Erreur de sauvegarde: ${fallbackMessage}`;
    }

    private getMessageSpecificError(message: string | null, reasons?: InvalidReason[]): string | null {
        if (message === 'GAME_NAME_ALREADY_EXISTS' || message === 'Game name already exists') {
            return DUPLICATE_NAME_ERROR_MESSAGE;
        }

        if (message === 'GAME_NOT_FOUND' || message === 'Game not found') {
            return MISSING_GAME_ERROR_MESSAGE;
        }

        if (message === 'GAME_INVALID') {
            return this.formatInvalidGameError(reasons);
        }

        return null;
    }

    private getStatusSpecificError(status: number, body: SaveErrorResponse | undefined): string | null {
        if (status === HttpStatusCode.Conflict) {
            return body?.detail || DUPLICATE_NAME_ERROR_MESSAGE;
        }

        if (status === HttpStatusCode.InternalServerError) {
            return SERVER_ERROR_MESSAGE;
        }

        return null;
    }

    private readErrorBody(error: unknown): SaveErrorResponse | undefined {
        if (!error || typeof error !== 'object' || Array.isArray(error)) {
            return undefined;
        }
        return error as SaveErrorResponse;
    }

    private readMessage(body: SaveErrorResponse | undefined): string | null {
        if (!body) return null;
        if (typeof body.message === 'string') return body.message;
        if (Array.isArray(body.message)) return body.message.join(', ');
        return null;
    }

    private formatInvalidGameError(reasons?: InvalidReason[]): string {
        if (!reasons?.length) {
            return INVALID_GAME_ERROR_MESSAGE;
        }

        const reasonMessages = [...new Set(
            reasons
                .map((reason) => this.describeInvalidReason(reason))
                .filter((message): message is string => !!message),
        )];

        if (!reasonMessages.length) {
            return INVALID_GAME_ERROR_MESSAGE;
        }

        if (reasonMessages.length === 1) {
            return `${LOCAL_INVALID_GAME_ERROR_PREFIX}: ${reasonMessages[0]}`;
        }

        return `${LOCAL_INVALID_GAME_ERROR_PREFIX}:\n- ${reasonMessages.join('\n- ')}`;
    }

    private describeInvalidReason(reason: InvalidReason): string | null {
        if (reason.code === InvalidReasonCode.SpawnOnWall) {
            return `au moins un point de depart est place sur un mur${this.formatPositionDetail(reason)}.`;
        }

        const mappedMessage = INVALID_REASON_MESSAGES.get(reason.code as InvalidReasonCode);
        if (mappedMessage) {
            return mappedMessage;
        }

        const unknownReasonMessage = this.formatUnknownReasonDetail(reason);
        if (unknownReasonMessage) {
            return unknownReasonMessage;
        }

        return null;
    }

    private formatPositionDetail(reason: InvalidReason): string {
        const rawDetail = (reason.detail ?? reason.details ?? '').trim();
        const simpleTupleMatch = rawDetail.match(/^(\d+)\s*,\s*(\d+)$/);
        if (simpleTupleMatch) {
            return ` a la position (${simpleTupleMatch[1]},${simpleTupleMatch[2]})`;
        }
        return '';
    }

    private formatUnknownReasonDetail(reason: InvalidReason): string | null {
        const rawDetail = (reason.detail ?? reason.details ?? '').trim();
        if (!rawDetail) {
            return null;
        }

        const simpleTupleMatch = rawDetail.match(/^(\d+)\s*,\s*(\d+)$/);
        if (simpleTupleMatch) {
            return `une regle de validation a echoue a la position (${simpleTupleMatch[1]},${simpleTupleMatch[2]}).`;
        }

        return rawDetail;
    }

    private shouldRecreateMissingGame(httpError: HttpErrorResponse): boolean {
        if (httpError.status !== HttpStatusCode.NotFound) {
            return false;
        }

        const body = this.readErrorBody(httpError.error);
        const message = this.readMessage(body);
        return message === 'GAME_NOT_FOUND' || message === 'Game not found';
    }

    private formatLocalValidationError(validation: BoardValidation): string {
        const failedChecks = validation.checks?.filter((check) => !check.isValid).map((check) => check.label) ?? [];
        if (failedChecks.length === 0) {
            return validation.message ? `${LOCAL_INVALID_GAME_ERROR_PREFIX}: ${validation.message}` : INVALID_GAME_ERROR_MESSAGE;
        }

        return failedChecks.length === 1
            ? `${LOCAL_INVALID_GAME_ERROR_PREFIX}: ${failedChecks[0]}`
            : `${LOCAL_INVALID_GAME_ERROR_PREFIX}:\n- ${failedChecks.join('\n- ')}`;
    }
}
