import { Injectable, inject } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { SizeKey } from '@app/classes/grid';
import { GameMode, Size } from '@app/constants/board.constants';
import { Board } from '@app/interfaces/board';
import { BoardConfigService } from '@app/services/board/board-config.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { GameObjects } from '@common/game';
import { SelectorService } from './selector.service';

export interface LoadResult {
    board: Board;
    objects?: GameObjects;
}

@Injectable({
    providedIn: 'root',
})
export class EditorLoaderService {
    private readonly boardConfigService = inject(BoardConfigService);
    private readonly editService = inject(EditBoardService);
    private readonly selectorService = inject(SelectorService);

    getEditBoardId(): string | undefined {
        let id = this.editService.boardId;
        if (id) return id;
        else id = sessionStorage.getItem('id') ?? undefined;
        if (id !== 'undefined') return id;
        return undefined;
    }

    async loadBoard(boardId: string | undefined): Promise<LoadResult> {
        if (!boardId) {
            return this.createNewBoard();
        }
        return this.loadExistingBoard(boardId);
    }

    private createNewBoard(): LoadResult {
        const config = this.boardConfigService.getConfig();
        const isDefaultConfig = config.size === Size.Small && config.mode === GameMode.Classic;
        if (isDefaultConfig) {
            const storageSize = sessionStorage.getItem('size') as SizeKey;
            const storageMode = (sessionStorage.getItem('mode') as GameMode | null) ?? GameMode.Classic;
            this.boardConfigService.setConfig(storageMode, storageSize);
        }
        const board = this.boardConfigService.createBoard();
        Cell.nextId = 0;
        this.selectorService.initItems(board.grid.size);
        return { board };
    }

    private async loadExistingBoard(boardId: string): Promise<LoadResult> {
        sessionStorage.setItem('id', boardId);
        this.editService.boardId = boardId;
        const board = await this.editService.getBoard();
        if (board) {
            const objects = this.editService.objects ?? { spawn: [] };
            this.selectorService.initItemsEdit(board, objects);
            return { board, objects };
        }
        return this.createNewBoard();
    }

    async resetBoard(boardId: string | undefined): Promise<LoadResult> {
        if (boardId) {
            this.editService.boardId = boardId;
            const board = await this.editService.getBoard();
            if (board) {
                const objects = this.editService.objects ?? { spawn: [] };
                this.selectorService.initItemsEdit(board, objects);
                return { board, objects };
            }
        }
        return this.resetNewBoard();
    }

    private resetNewBoard(): LoadResult {
        Cell.nextId = 0;
        const board = this.boardConfigService.createBoard();
        this.selectorService.initItems(board.grid.size);
        return { board };
    }
}
