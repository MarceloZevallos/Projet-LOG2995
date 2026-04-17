import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MAX_LENGTH_DESCRIPTION, MAX_LENGTH_NAME } from '@app/constants/editor.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import { Board } from '@app/interfaces/board';
import { BoardValidation } from '@app/interfaces/board-validation';
import { BoardValidationService } from '@app/services/board/board-validation.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { EditorLoaderService } from './editor-loader.service';
import { EditorSaveService } from './editor-save.service';

const LOADING_VALIDATION: BoardValidation = {
    isValid: false,
    message: 'Chargement de la carte...',
    checks: [],
};

type MetaFieldName = 'name' | 'description';

const FIELD_LABELS: Record<MetaFieldName, string> = {
    name: 'Le nom du jeu',
    description: 'La description',
};

function trimmedRequiredValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
        const value = control.value;
        if (typeof value !== 'string') {
            return Validators.required(control);
        }

        return value.trim().length > 0 ? null : { required: true };
    };
}

@Injectable()
export class EditorBoardFacadeService {
    private readonly destroyRef = inject(DestroyRef);
    private readonly loaderService = inject(EditorLoaderService);
    private readonly saveService = inject(EditorSaveService);
    private readonly validationService = inject(BoardValidationService);
    private readonly notificationService = inject(NotificationService);
    private readonly router = inject(Router);

    readonly board = signal<Board | null>(null);
    readonly metaForm = new FormGroup({
        name: new FormControl('', {
            nonNullable: true,
            validators: [trimmedRequiredValidator(), Validators.maxLength(MAX_LENGTH_NAME)],
        }),
        description: new FormControl('', {
            nonNullable: true,
            validators: [trimmedRequiredValidator(), Validators.maxLength(MAX_LENGTH_DESCRIPTION)],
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
            this.notificationService.showError(this.buildInvalidFormMessage());
            return;
        }

        const { name, description } = this.metaForm.getRawValue();
        board.name = name;
        board.description = description;
        const boardId = this.loaderService.getEditBoardId();
        void this.performSave(board, boardId);
    }

    private async loadBoard(loadAction: () => Promise<{ board: Board }>): Promise<void> {
        try {
            const result = await loadAction();
            this.board.set(result.board);
            this.metaForm.patchValue({
                name: result.board.name,
                description: result.board.description,
            });
        } catch (error) {
            this.notificationService.showError(`Impossible de charger le jeu : ${error}`);
        }
    }

    private subscribeSaveResults(): void {
        this.saveService.saveResult$
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((result) => {
                if (result.success) {
                    this.notificationService.showSuccess(result.message);
                    void this.router.navigate([APP_ROUTE_LINKS.home]);
                    return;
                }

                this.notificationService.showError(result.message);
            });
    }

    private async performSave(board: Board, boardId: string | undefined): Promise<void> {
        const validationError = await this.saveService.saveBoard(board, boardId);
        if (validationError) {
            this.notificationService.showError(validationError.message);
        }
    }

    getFieldErrorMessage(fieldName: MetaFieldName): string | null {
        return this.getFieldErrorMessageInternal(fieldName, true);
    }

    private getFieldErrorMessageInternal(fieldName: MetaFieldName, requireTouched: boolean): string | null {
        const control = this.metaForm.controls[fieldName];
        if (requireTouched && !control.touched) {
            return null;
        }

        if (control.hasError('required')) {
            return `${FIELD_LABELS[fieldName]} est obligatoire.`;
        }

        if (control.hasError('maxlength')) {
            const maxLength = fieldName === 'name' ? MAX_LENGTH_NAME : MAX_LENGTH_DESCRIPTION;
            return `${FIELD_LABELS[fieldName]} ne peut pas depasser ${maxLength} caracteres.`;
        }

        return null;
    }

    private buildInvalidFormMessage(): string {
        const errors = this.getFormErrorMessages();
        if (!errors.length) {
            return 'Veuillez corriger les informations du jeu avant de sauvegarder.';
        }

        return `Veuillez corriger les champs suivants :\n- ${errors.join('\n- ')}`;
    }

    private getFormErrorMessages(): string[] {
        return (Object.keys(FIELD_LABELS) as MetaFieldName[])
            .map((fieldName) => this.getFieldErrorMessageInternal(fieldName, false))
            .filter((message): message is string => !!message);
    }
}
