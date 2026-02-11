import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, TemplateRef, ViewChild } from '@angular/core';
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
import { GridService } from '@app/services/game/grid/grid.service';
import { SelectorService } from '@app/services/selector.service';
import { getSpawnLimitsByGridSize } from '@app/services/spawn-limits';

import { MatDialog } from '@angular/material/dialog';
import { AppMaterialModule } from '@app/modules/material.module';
import { GameService } from '@app/services/game/game.service';

type SpawnPoint = { row: number; col: number };

type SpawnPayload = { spawn: SpawnPoint[] };

type CreateGamePayload = {
  name: string;
  description: string;
  size: number;
  mode: number;
  grid: number[][];
  objects: SpawnPayload;
  previewImage: string;
};

type CellClickEvent = { cell: Cell; event: MouseEvent };

type InvalidReason = { code: string; detail?: string };

type GameInvalidResponse = { message: string; reasons?: InvalidReason[] };

type SpawnValidationResult = { isValid: boolean; message: string };

enum TextureType {
  Wall = 'wall',
  Empty = 'empty',
  None = 'none',
  Water = 'water',
  Terrain = 'terrain',
}

enum MouseButton {
  Primary = 0,
  Secondary = 2,
}

const textureCodeByType: Record<TextureType, number> = {
  [TextureType.Wall]: 2,
  [TextureType.Empty]: 0,
  [TextureType.None]: 0,
  [TextureType.Water]: TILE_WATER,
  [TextureType.Terrain]: 1,
};

@Component({
  selector: 'app-editor-page',
  standalone: true,
  imports: [EditorGridComponent, EditorSelectorComponent, CommonModule, ReactiveFormsModule, RouterLink, AppMaterialModule],
  templateUrl: './editor-page.component.html',
  styleUrl: './editor-page.component.scss',
})

export class EditorPageComponent implements OnInit {
  private readonly gridService = inject(GridService);
  private readonly selectorService = inject(SelectorService);
  private readonly gameService = inject(GameService);
  private readonly matDialog = inject(MatDialog);

  grid: Grid = this.gridService.createGrid();
  tiles: SelectorTile[] = [];
  objects: SelectorObject[] = [];

  isSaving = false;
  dialogMessage = '';

  @ViewChild('infoDialogContent')
  private readonly infoDialogContentRef!: TemplateRef<HTMLElement>;

  private isMouseDown = false;
  private activeButton: number | null = null;
  private isShiftPressed = false;

  metaForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_LENGTH_NAME)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(MAX_LENGTH_DESCRIPTION)] }),
  });

  onItemClick(item: SelectorItem): void {
    this.selectorService.deactivateItems();
    item.isActive = true;
  }

  onCellClick(eventData: CellClickEvent): void {
    const { cell, event } = eventData;
    event.preventDefault();
    this.isMouseDown = true;
    this.activeButton = event.button;
    this.isShiftPressed = event.shiftKey;

    const activeItem = this.selectorService.getActiveItem();
    const button = event.button;

    if (button === MouseButton.Primary) {
      if (activeItem)
        activeItem.apply(cell);
    } else if (button === MouseButton.Secondary) {
      if (this.isShiftPressed)
        cell.resetObject();
      else
        cell.resetTile();
    }
  }

  onCellMouseEnter(cell: Cell): void {
    if (!this.isMouseDown || this.activeButton === null) return;
    const activeItem = this.selectorService.getActiveItem();
    if (this.activeButton === MouseButton.Primary) {
      if (activeItem)
        activeItem.apply(cell);
      return;
    }
    if (this.activeButton === MouseButton.Secondary) {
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

  resetBoard(): void {
    this.grid = this.gridService.createGrid();
    this.selectorService.initItems(this.grid.size);
    this.tiles = this.selectorService.tiles;
    this.objects = this.selectorService.objects;
  }

  saveGame(): void {
    if (this.isSaving) return;
    if (this.metaForm.invalid) {
      this.metaForm.markAllAsTouched();
      this.openDialog('Veuillez remplir un nom et une description valides.');
      return;
    }

    const { name, description } = this.metaForm.getRawValue();
    const payload = this.buildSaveRequest(name.trim(), description.trim());

    const validation = this.validateSpawns(payload.objects.spawn.length);
    if (!validation.isValid) {
      this.openDialog(`Erreur de sauvegarde: ${validation.message}`);
      return;
    }


    this.isSaving = true;
    this.gameService.createGame(payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.openDialog('Jeu sauvegardé avec succès!');
      },

      error: (err: HttpErrorResponse) => {
        this.isSaving = false;
        const body = err.error as Partial<GameInvalidResponse> | undefined;
        const msg = body?.message ?? (typeof err.error === 'string' ? err.error : null) ?? `Erreur HTTP ${err.status}`;
        this.openDialog(`Erreur de sauvegarde: ${msg}`);
      },
    });
  }

  private validateSpawns(spawnCount: number): SpawnValidationResult {
    const gridSize = SIZES.get(this.grid.size) ?? this.grid.cells.length;
    const limits = getSpawnLimitsByGridSize(gridSize);

    if (spawnCount < limits.min) return { isValid: false, message: `Min ${limits.min} spawns requis (actuellement ${spawnCount}).` };
    if (spawnCount > limits.max) return { isValid: false, message: `Max ${limits.max} spawns depasse.` };
    return { isValid: true, message: '' };
  }

  private buildSaveRequest(name: string, description: string): CreateGamePayload {
    const cells = this.grid.cells;
    const grid: number[][] = [];
    const payloadObjects: SpawnPayload = { spawn: [] };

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


  private buttonPreviewImage(grid: number[][]): string {
    const size = grid.length;
    const canvas = document.createElement('canvas');

    canvas.width = size * PREVIEW_SCALE;
    canvas.height = size * PREVIEW_SCALE;

    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    for (let rowIndex = 0; rowIndex < size; rowIndex++) {
      for (let columnIndex = 0; columnIndex < size; columnIndex++) {
        const tileCode = grid[rowIndex][columnIndex];

        if (tileCode === 2) ctx.fillStyle = '#3b3b3b';
        else if (tileCode === TILE_WATER) ctx.fillStyle = '#4aa3df';
        else if (tileCode === 1) ctx.fillStyle = '#6dbf4b';
        else ctx.fillStyle = '#f0f0f0';

        ctx.fillRect(columnIndex * PREVIEW_SCALE, rowIndex * PREVIEW_SCALE, PREVIEW_SCALE, PREVIEW_SCALE);
      }
    }
    return canvas.toDataURL('image/png');
  }

  private openDialog(message: string): void {
    this.dialogMessage = message;
    this.matDialog.open(this.infoDialogContentRef);
  }

  private textureToServerCode(texture: string): number {
    const normalizedTexture = texture.toLowerCase() as TextureType;
    return textureCodeByType[normalizedTexture] ?? textureCodeByType[TextureType.Terrain];
  }
  private isSpawn(cell: Cell): boolean {
    return cell.object?.texture === 'spawn';
  }
}
