import { Injectable, inject } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { SPAWN, WALL } from '@app/constants/board-mapping.constants';
import { MouseButton } from '@app/constants/editor.constants';
import { SelectorItem } from '@app/interfaces/selector-item';
import { BoardGridService } from '@app/services/board/board-grid.service';
import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { SelectorService } from './selector.service';

@Injectable({
    providedIn: 'root',
})
export class EditorMouseService {
    private readonly boardGridService = inject(BoardGridService);
    private readonly selectorService = inject(SelectorService);
    private readonly sanctuaryService = inject(SanctuaryService);

    private isLeftMouseDown = false;
    private isRightMouseDown = false;
    private isShiftDown = false;
    private activeGrid: Grid | null = null;
    lastCellHovered: Cell | null = null;

    resetMouseState(): void {
        this.isLeftMouseDown = false;
        this.isRightMouseDown = false;
    }

    resetAllState(): void {
        this.isLeftMouseDown = false;
        this.isRightMouseDown = false;
        this.isShiftDown = false;
        this.activeGrid = null;
    }

    handleShiftDown(cell: Cell | null): void {
        if (!this.isShiftDown) {
            this.isShiftDown = true;
            if (this.isRightMouseDown && cell && this.activeGrid) {
                this.clearCell(cell, this.activeGrid);
            }
        }
    }

    handleShiftUp(cell: Cell | null): void {
        if (this.isShiftDown) {
            this.isShiftDown = false;
            if (this.isRightMouseDown && cell && this.activeGrid) {
                this.clearCell(cell, this.activeGrid);
            }
        }
    }

    handleCellClick(cell: Cell, event: MouseEvent, grid: Grid): void {
        event.preventDefault();
        const button = event.button;
        this.lastCellHovered = cell;
        this.activeGrid = grid;

        const activeItem = this.selectorService.getActiveItem();
        if (button === MouseButton.Left) {
            this.isLeftMouseDown = true;
            if (activeItem?.texture.includes('sanctuary')) {
                if (this.selectorService.isValidSanctuaryPosition(cell, grid))
                    activeItem.apply(cell);
            } else if (activeItem?.texture === SPAWN) {
                if (!this.sanctuaryService.isUnderSanctuary(cell, grid))
                    activeItem.apply(cell);
            } else if (activeItem?.texture === WALL || activeItem?.texture.includes('sanctuary')) {
                if (this.sanctuaryService.isUnderSanctuary(cell, grid))
                    this.selectorService.removeSanctuary(cell, grid);
                activeItem.apply(cell);
            } else if (activeItem) activeItem.apply(cell);
        } else if (button === MouseButton.Right) {
            this.isRightMouseDown = true;
            this.clearCell(cell, grid);
        }
    }

    handleCellMouseEnter(cell: Cell, grid: Grid): void {
        this.activeGrid = grid;
        if (this.isLeftMouseDown || this.isRightMouseDown) {
            if (!this.lastCellHovered) {
                this.lastCellHovered = cell;
                return;
            }
            const activeItem = this.selectorService.getActiveItem();
            const hoveredCells = this.boardGridService.getCellLine(grid, this.lastCellHovered, cell);
            if (this.isLeftMouseDown) {
                this.applyToHoveredCells(activeItem, hoveredCells, grid);
            } else if (this.isRightMouseDown) {
                this.resetHoveredCells(hoveredCells, grid);
            }
        }
        this.lastCellHovered = cell;
    }

    private applyToHoveredCells(activeItem: SelectorItem | null, hoveredCells: Cell[], grid: Grid): void {
        if (!activeItem || !this.selectorService.isTile(activeItem)) return;

        for (const hoveredCell of hoveredCells.slice(1)) {
            if (this.sanctuaryService.isUnderSanctuary(hoveredCell, grid))
                this.selectorService.removeSanctuary(hoveredCell, grid);
            activeItem.apply(hoveredCell);
        }
    }

    private resetHoveredCells(hoveredCells: Cell[], grid: Grid): void {
        for (const hoveredCell of hoveredCells) {
            this.clearCell(hoveredCell, grid);
        }
    }

    private clearCell(cell: Cell, grid: Grid): void {
        if (this.isShiftDown) {
            if (this.sanctuaryService.isUnderSanctuary(cell, grid)) {
                this.selectorService.removeSanctuary(cell, grid);
                return;
            }

            cell.resetObject();
            return;
        }

        cell.resetTile();
    }
}
