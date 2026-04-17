import { Component } from '@angular/core';
import { BuffPanelComponent } from '@app/components/buff-panel/buff-panel.component';
import { ChatBoxComponent } from '@app/components/chat-box/chat-box.component';
import { CombatPanelComponent } from '@app/components/combat-panel/combat-panel.component';
import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { ToastComponent } from '@app/components/toast/toast.component';
import { GamePageComponentInteractionBase } from '@app/pages/game-page/game-page.component.interaction';
import { BuffChoice, CombatPosture, PartyPlayer } from '@common/party';

@Component({
    selector: 'app-game-page',
    standalone: true,
    imports: [EditorGridComponent, ToastComponent, ChatBoxComponent, CombatPanelComponent, BuffPanelComponent],
    templateUrl: './src/app/pages/game-page/game-page.component.html',
    styleUrl: './src/app/pages/game-page/game-page.component.scss',
})
export class GamePageComponent extends GamePageComponentInteractionBase {
    getSelectedCombatPosture(): CombatPosture {
        return this.selectedCombatPosture() ?? CombatPosture.None;
    }

    isCtfMode(): boolean {
        return super.isCtfMode();
    }

    playerHasFlag(currentPlayer: PartyPlayer | undefined | null): boolean {
        return super.playerHasFlag(currentPlayer);
    }

    isVirtualPlayer(currentPlayer: PartyPlayer): boolean {
        return super.isVirtualPlayer(currentPlayer);
    }

    getTeamBadgeClass(currentPlayer: PartyPlayer): string | null {
        return super.getTeamBadgeClass(currentPlayer);
    }

    canInitiateFlagTransfer(targetPlayer: PartyPlayer): boolean {
        return super.canInitiateFlagTransfer(targetPlayer);
    }

    requestFlagTransfer(targetPlayer: PartyPlayer): void {
        super.requestFlagTransfer(targetPlayer);
    }

    respondToFlagTransfer(accept: boolean): void {
        super.respondToFlagTransfer(accept);
    }

    getFlagTransferLabel(targetPlayer: PartyPlayer): string {
        return super.getFlagTransferLabel(targetPlayer);
    }

    getFlagTransferPrompt(): string {
        return super.getFlagTransferPrompt();
    }

    getPendingFlagTransferStatus(): string {
        return super.getPendingFlagTransferStatus();
    }

    onChooseBuffOption(choice: BuffChoice): void {
        super.chooseBuffOption(choice);
    }
}
