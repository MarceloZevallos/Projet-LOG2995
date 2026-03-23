import { Injectable } from '@angular/core';
import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { MouseButton } from '@app/constants/editor.constants';
import { SelectorItem } from '@app/interfaces/selector-item';
import { BoardGridService } from '@app/services/board/board-grid.service';
import { SelectorService } from './selector.service';

@Injectable({
    providedIn: 'root',
})
export class EditorMouseService {
    private isLeftMouseDown = false;
    private isRightMouseDown = false;
    private isShiftDown = false;
    lastCellHovered: Cell | null = null;

    constructor(
        private readonly boardGridService: BoardGridService,
        private readonly selectorService: SelectorService,
    ) {}

    resetMouseState(): void {
        this.isLeftMouseDown = false;
        this.isRightMouseDown = false;
    }

    resetAllState(): void {
        this.isLeftMouseDown = false;
        this.isRightMouseDown = false;
        this.isShiftDown = false;
    }

    handleShiftDown(cell: Cell | null): void {
        if (!this.isShiftDown) {
            this.isShiftDown = true;
            if (this.isRightMouseDown && cell) {
                cell.resetObject();
            }
        }
    }

    handleShiftUp(cell: Cell | null): void {
        if (this.isShiftDown) {
            this.isShiftDown = false;
            if (this.isRightMouseDown && cell) {
                cell.resetTile();
            }
        }
    }

    handleCellClick(cell: Cell, event: MouseEvent): void {
        event.preventDefault();
        const button = event.button;
        this.lastCellHovered = cell;

        const activeItem = this.selectorService.getActiveItem();
        if (button === MouseButton.Left) {
            this.isLeftMouseDown = true;
            if (activeItem) activeItem.apply(cell);
        } else if (button === MouseButton.Right) {
            this.isRightMouseDown = true;
            this.clearCell(cell);
        }
    }

    handleCellMouseEnter(cell: Cell, grid: Grid): void {
        if (this.isLeftMouseDown || this.isRightMouseDown) {
            if (!this.lastCellHovered) {
                this.lastCellHovered = cell;
                return;
            }
            const activeItem = this.selectorService.getActiveItem();
            const hoveredCells = this.boardGridService.getCellLine(grid, this.lastCellHovered, cell);
            if (this.isLeftMouseDown) {
                this.applyToHoveredCells(activeItem, hoveredCells);
            } else if (this.isRightMouseDown) {
                this.resetHoveredCells(hoveredCells);
            }
        }
        this.lastCellHovered = cell;
    }

    private applyToHoveredCells(activeItem: SelectorItem | null, hoveredCells: Cell[]): void {
        if (activeItem) {
            for (const hoveredCell of hoveredCells) {
                activeItem.apply(hoveredCell);
            }
        }
    }

    private resetHoveredCells(hoveredCells: Cell[]): void {
        for (const hoveredCell of hoveredCells) {
            this.clearCell(hoveredCell);
        }
    }

    private clearCell(cell: Cell): void {
        if (cell.object) {
            cell.resetObject();
            return;
        }

        if (!this.isShiftDown) {
            cell.resetTile();
            return;
        }

        cell.resetObject();
    }
}
