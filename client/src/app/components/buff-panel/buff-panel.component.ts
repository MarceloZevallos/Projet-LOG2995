import { Component, computed, EventEmitter, HostBinding, Input, Output } from '@angular/core';
import { Sanctuary } from '@common/game';
import { BuffChoice, BuffRoundPlayerResult, BuffState, PartyPlayer, PlayerId } from '@common/party';
import { BuffType } from '@common/player';

@Component({
  selector: 'app-buff-panel',
  standalone: true,
  imports: [],
  templateUrl: './buff-panel.component.html',
  styleUrl: './buff-panel.component.scss',
})
export class BuffPanelComponent {
  @Input({ required: true }) buff!: BuffState;
  @Input() currentPlayer?: PartyPlayer;
  @Input() currentPlayerId: PlayerId | null = null;
  @Input() selectedChoice: BuffChoice = BuffChoice.None;
  @Input() hasSubmittedChoice = false;
  @Input() canChooseOption: boolean;
  @Input() playerRound?: BuffRoundPlayerResult;
  @Input({ required: true }) sanctuary: Sanctuary | undefined;

  @Output() optionSelected = new EventEmitter<BuffChoice>();
  @Output() roundAnimationCompleted = new EventEmitter<number>();
  @Output() finishingAnimationCompleted = new EventEmitter<void>();

  buffType = BuffType;
  buffChoice = BuffChoice;

  @HostBinding('class.buff-panel--health')
  get isHealthTheme(): boolean {
    return this.isHealthSanctuary();
  }

  readonly isHealthSanctuary = computed(() => {
    return this.sanctuary?.type === BuffType.Health;
  });

  chooseOption(choice: BuffChoice): void {
    if (!this.canChooseOption) return;
    this.optionSelected.emit(choice);
  }
}
