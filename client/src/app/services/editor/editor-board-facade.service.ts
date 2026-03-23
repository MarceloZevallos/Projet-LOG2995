import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { MAX_LENGTH_DESCRIPTION, MAX_LENGTH_NAME } from '@app/constants/editor.constants';
import { Board } from '@app/interfaces/board';
import { BoardValidation } from '@app/interfaces/board-validation';
import { BoardValidationService } from '@app/services/board/board-validation.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { EditorLoaderService } from './editor-loader.service';
import { EditorSaveService } from './editor-save.service';

enum DialogMessages {
    InvalidForm = 'Veuillez remplir un nom et une description valides.',
}

const LOADING_VALIDATION: BoardValidation = {
    isValid: false,
    message: 'Chargement de la carte...',
    checks: [],
};

@Injectable()
export class EditorBoardFacadeService {
    private readonly destroyRef = inject(DestroyRef);
    private readonly loaderService = inject(EditorLoaderService);
    private readonly saveService = inject(EditorSaveService);
    private readonly validationService = inject(BoardValidationService);
    private readonly notificationService = inject(NotificationService);

    readonly board = signal<Board | null>(null);
    readonly metaForm = new FormGroup({
        name: new FormControl('', {
            nonNullable: true,
            validators: [Validators.required, Validators.maxLength(MAX_LENGTH_NAME)],
        }),
        description: new FormControl('', {
            nonNullable: true,
            validators: [Validators.required, Validators.maxLength(MAX_LENGTH_DESCRIPTION)],
        }),
    });

    constructor() {
        this.subscribeSaveResults();
    }

    async initialize(): Promise<void> {
        const boardId = this.loaderService.getEditBoardId();
        await this.loadBoard(() => this.loaderService.loadBoard(boardId));
    }

    async reset(): Promise<void> {
        const boardId = this.loaderService.getEditBoardId();
        await this.loadBoard(() => this.loaderService.resetBoard(boardId));
    }

    getBoardValidation(): BoardValidation {
        const board = this.board();
        if (!board) {
            return LOADING_VALIDATION;
        }

        return this.validationService.validateBoard(board);
    }

    saveBoard(): void {
        const board = this.board();
        if (!board) return;

        if (this.metaForm.invalid) {
            this.metaForm.markAllAsTouched();
            this.notificationService.showError(DialogMessages.InvalidForm);
            return;
        }

        const { name, description } = this.metaForm.getRawValue();
        board.name = name;
        board.description = description;

        const boardId = this.loaderService.getEditBoardId();
        const validationError = this.saveService.saveBoard(board, boardId);
        if (validationError) {
            this.notificationService.showError(validationError.message);
        }
    }

    private async loadBoard(loadAction: () => Promise<{ board: Board }>): Promise<void> {
        try {
            const result = await loadAction();
            this.board.set(result.board);
            this.metaForm.patchValue({
                name: result.board.name,
                description: result.board.description,
            });
        } catch (err) {
            this.notificationService.showError(`Failed to load board: ${err}`);
        }
    }

    private subscribeSaveResults(): void {
        this.saveService.saveResult$
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((result) => {
                if (result.success) {
                    this.notificationService.showSuccess(result.message);
                    return;
                }

                this.notificationService.showError(result.message);
            });
    }
}
