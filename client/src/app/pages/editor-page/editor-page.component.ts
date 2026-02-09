import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { EditorSelectorComponent } from '@app/components/editor-selector/editor-selector.component';

import { Cell } from '@app/classes/cell';
import { Grid, SIZES } from '@app/classes/grid';
import { SelectorObject } from '@app/classes/selector-object';
import { SelectorTile } from '@app/classes/selector-tile';
import { SelectorItem } from '@app/interfaces/selector-item';

import { MAX_LENGTH_DESCRIPTION, MAX_LENGTH_NAME, PREVIEW_SCALE, TILE_WATER } from '@app/constants/consts';
import { GridService } from '@app/services/grid.service';
import { SelectorService } from '@app/services/selector.service';
import { getSpawnLimitsByGridSize } from '@app/services/spawn-limits';

import { GameService } from '@app/services/game/game.service';

type CreateGamePayload = {
  name: string;
  description: string;
  size: number;
  mode: number;
  grid: number[][];
  objects: { spawn: { row: number; col: number }[]; };
  previewImage: string;
};


type InvalidReason = { code: string; detail?: string };

type GameInvalidResponse = { message: string; reasons?: InvalidReason[] };

@Component({
  selector: 'app-editor-page',
  standalone: true,
  imports: [EditorGridComponent, EditorSelectorComponent, CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './editor-page.component.html',
  styleUrl: './editor-page.component.scss',
})

export class EditorPageComponent implements OnInit {
  private readonly gridService = inject(GridService);
  private readonly selectorService = inject(SelectorService);
  private readonly gameService = inject(GameService);

  grid!: Grid;
  tiles!: SelectorTile[];
  objects!: SelectorObject[];

  isSaving = false;
  private isMouseDown = false;
  private activeButton: number | null = null;
  private isShiftPressed = false;

  metaForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_LENGTH_NAME)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_LENGTH_DESCRIPTION)] }),
  });

  onItemClick(item: SelectorItem) {
    this.selectorService.deactivateItems();
    item.isActive = true;
  }

  onCellClick(data: { cell: Cell, event: MouseEvent }) {
    const { cell, event } = data;
    event.preventDefault();
    this.isMouseDown = true;
    this.activeButton = event.button;
    this.isShiftPressed = event.shiftKey;

    const activeItem = this.selectorService.getActiveItem();
    const button = event.button;

    if (button === 0) {
      if (activeItem)
        activeItem.apply(cell);
    } else if (button === 2) {
      if (this.isShiftPressed)
        cell.resetObject();
      else
        cell.resetTile();
    }
  }

  onCellMouseEnter(cell: Cell): void {
    if (!this.isMouseDown || this.activeButton === null) return;
    const activeItem = this.selectorService.getActiveItem();
    if (this.activeButton === 0) {
      if (activeItem)
        activeItem.apply(cell);
      return;
    }
    if (this.activeButton === 2) {
      if (this.isShiftPressed)
        cell.resetObject();
      else
        cell.resetTile();
    }
  }

  onCellUnclick(): void {
    this.isMouseDown = false;
    this.activeButton = null;
    this.isShiftPressed = false;
  }

  preventContext(event: MouseEvent): void {
    event.preventDefault();
  }

  ngOnInit(): void {
    this.resetBoard();
  }

  resetBoard() {
    this.grid = this.gridService.createGrid();
    this.selectorService.initItems(this.grid.size);
    this.tiles = this.selectorService.tiles;
    this.objects = this.selectorService.objects;
  }

  saveGame(): void {
    if (this.isSaving) return;
    if (this.metaForm.invalid) {
      this.metaForm.markAllAsTouched();
      alert('Veuillez remplir un nom et une description valides.');
      return;
    }

    const { name, description } = this.metaForm.getRawValue();
    const payload = this.buildSaveRequest(name.trim(), description.trim());

    const validation = this.validateSpawns(payload.objects.spawn.length);
    if (!validation.isValid) {
      alert(`Erreur de sauvegarde: ${validation.message}`);
      return;
    }


    this.isSaving = true;
    this.gameService.createGame(payload).subscribe({
      next: () => {
        this.isSaving = false;
        alert('Jeu sauvegardé avec succès!');
      },

      error: (err: HttpErrorResponse) => {
        this.isSaving = false;
        const body = err.error as Partial<GameInvalidResponse> | undefined;
        const msg = body?.message ?? (typeof err.error === 'string' ? err.error : null) ?? `Erreur HTTP ${err.status}`;
        alert(`Erreur de sauvegarde: ${msg}`);
      },
    });
  }

  private validateSpawns(n: number): { isValid: boolean; message: string } {
    const gridSize = SIZES.get(this.grid.size) ?? this.grid.cells.length;
    const limits = getSpawnLimitsByGridSize(gridSize);

    if (n < limits.min) return { isValid: false, message: `Min ${limits.min} spawns requis (actuellement ${n}).` };
    if (n > limits.max) return { isValid: false, message: `Max ${limits.max} spawns depasse.` };
    return { isValid: true, message: '' };
  }

  private buildSaveRequest(name: string, description: string): CreateGamePayload {
    const cells = this.grid.cells;
    const grid: number[][] = [];
    const payloadObjects = { spawn: [] as { row: number; col: number }[] };

    for (let row = 0; row < cells.length; row++) {
      grid[row] = [];
      for (let col = 0; col < cells[row].length; col++) {
        const cell = cells[row][col];

        const code = this.textureToServerCode(cell.texture);
        grid[row][col] = code;

        if (this.isSpawn(cell)) payloadObjects.spawn.push({ row, col });
      }
    }

    const size = cells.length;
    const mode = this.gridService.mode === 'ctf' ? 2 : 1;
    const previewImage = this.buttonPreviewImage(grid);

    return { name, description, grid, size, mode, objects: payloadObjects, previewImage };
  }

  // JUSTE UN TEST -Marcelo
  private buttonPreviewImage(grid: number[][]): string {
    const size = grid.length;
    const canvas = document.createElement('canvas');

    canvas.width = size * PREVIEW_SCALE;
    canvas.height = size * PREVIEW_SCALE;

    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const v = grid[r][c];

        if (v === 2) ctx.fillStyle = '#3b3b3b';
        else if (v === TILE_WATER) ctx.fillStyle = '#4aa3df';
        else if (v === 1) ctx.fillStyle = '#6dbf4b';
        else ctx.fillStyle = '#f0f0f0';

        ctx.fillRect(c * PREVIEW_SCALE, r * PREVIEW_SCALE, PREVIEW_SCALE, PREVIEW_SCALE);
      }
    }
    return canvas.toDataURL('image/png');
  }

  private textureToServerCode(texture: string): number {


    switch (texture.toLowerCase()) {
      case 'wall':
        return 2;
      case 'empty':
      case 'none':
        return 0;
      case 'water':
        return TILE_WATER;
      case 'terrain':
      default:
        return 1;
    }
  }
  private isSpawn(cell: Cell): boolean {
    return cell.object?.texture === 'spawn';
  }
}
