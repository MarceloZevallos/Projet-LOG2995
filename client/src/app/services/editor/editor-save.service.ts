import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Board } from '@app/interfaces/board';
import { BoardPayloadService } from '@app/services/board/board-payload.service';
import { BoardValidationService } from '@app/services/board/board-validation.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { GameService } from '@app/services/game/game.service';
import { Game } from '@common/game';
import { Observable, Subject } from 'rxjs';

interface InvalidReason {
    code: string;
    detail?: string;
    details?: string;
}

interface SaveErrorResponse {
    message?: string | string[];
    detail?: string;
    error?: string;
    reasons?: InvalidReason[];
}

const SAVE_SUCCESS_MESSAGE = 'Jeu sauvegarde avec succes!';
const RECREATED_SAVE_SUCCESS_MESSAGE = 'Le jeu original avait ete supprime. Vos modifications ont ete enregistrees comme un nouveau jeu.';
const DUPLICATE_NAME_ERROR_MESSAGE = 'Un jeu avec ce nom existe deja. Veuillez choisir un autre nom.';
const MISSING_GAME_ERROR_MESSAGE = 'Le jeu que vous modifiez n\'existe plus. Retournez a la liste et ouvrez-le de nouveau.';
const SERVER_ERROR_MESSAGE = 'Le serveur a rencontre une erreur lors de la sauvegarde. Verifiez votre connexion et reessayez.';
const NETWORK_ERROR_MESSAGE = 'Impossible de joindre le serveur. Verifiez votre connexion et reessayez.';
const INVALID_GAME_ERROR_MESSAGE = 'Le jeu ne peut pas etre sauvegarde tant que la carte contient des erreurs.';

export interface SaveResult {
    success: boolean;
    message: string;
    newBoardId?: string;
}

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

    saveBoard(board: Board, boardId: string | undefined): SaveResult | null {
        const validation = this.boardValidationService.validateBoard(board);
        if (!validation.isValid) {
            return {
                success: false,
                message: `Erreur de sauvegarde ici: ${validation.message}`,
            };
        }

        const payload = this.boardPayloadService.boardToPayload(board);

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
                error: (err: HttpErrorResponse) => {
                    this.saveResultSubject.next({
                        success: false,
                        message: this.formatSaveError(err),
                    });
                },
            });
    }

    private createBoard(payload: Partial<Game>): void {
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
                        message: SAVE_SUCCESS_MESSAGE,
                        newBoardId,
                    });
                },
                error: (err: HttpErrorResponse) => {
                    this.saveResultSubject.next({
                        success: false,
                        message: this.formatSaveError(err),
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

    private formatSaveError(err: HttpErrorResponse): string {
        if (err.status === 0) {
            return NETWORK_ERROR_MESSAGE;
        }

        const body = this.readErrorBody(err.error);
        const message = this.readMessage(body);
        const messageSpecificError = this.getMessageSpecificError(message, body?.reasons);
        if (messageSpecificError) {
            return messageSpecificError;
        }

        const statusSpecificError = this.getStatusSpecificError(err.status, body);
        if (statusSpecificError) {
            return statusSpecificError;
        }

        if (body?.detail) {
            return body.detail;
        }

        const rawError = typeof err.error === 'string' ? err.error : null;
        const fallbackMessage = message || rawError || `Erreur HTTP ${err.status}`;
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

        const reasonMessage = this.describeInvalidReason(reasons[0]);
        return reasonMessage ? `Sauvegarde impossible: ${reasonMessage}` : INVALID_GAME_ERROR_MESSAGE;
    }

    private describeInvalidReason(reason: InvalidReason): string | null {
        switch (reason.code) {
            case 'name_required':
                return 'le nom du jeu est obligatoire.';
            case 'description_required':
                return 'la description du jeu est obligatoire.';
            case 'size_invalid':
                return 'la taille de la carte est invalide.';
            case 'grid_invalid':
                return 'la grille du jeu est invalide.';
            case 'spawn_count':
                return 'le nombre de points de depart est invalide.';
            case 'spawn_out_of_bounds':
                return 'au moins un point de depart est place hors de la carte.';
            case 'grid_not_accessible':
            case 'INACCESSIBLE_TERRAIN':
                return 'toutes les tuiles de terrain doivent etre accessibles.';
            case 'grid_terrain_coverage':
            case 'TERRAIN_COVERAGE_INSUFFICIENT':
                return 'au moins 50 % de la carte doit etre compose de terrain.';
            default:
                return reason.detail || reason.details || null;
        }
    }
}
