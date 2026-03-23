import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { GameMode, Size } from '@app/constants/board.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import { BoardConfigService } from '@app/services/board/board-config.service';
import { EditBoardService } from '@app/services/board/edit-board.service';

@Injectable({
    providedIn: 'root',
})
export class BoardCreationFacadeService {
    private readonly router = inject(Router);
    private readonly boardConfigService = inject(BoardConfigService);
    private readonly editBoardService = inject(EditBoardService);

    async proceedToEditor(mode: GameMode, size: Size): Promise<void> {
        this.editBoardService.resetId();
        this.boardConfigService.setConfig(mode, size);
        await this.router.navigate([APP_ROUTE_LINKS.editor]);
    }
}
