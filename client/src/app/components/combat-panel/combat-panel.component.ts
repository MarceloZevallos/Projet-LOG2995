import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { CombatPosture, CombatRoundPlayerResult, CombatState, PartyPlayer, PlayerId } from '@common/party';
import { CombatPanelBase } from './combat-panel.base';

@Component({
    selector: 'app-combat-panel',
    standalone: true,
    templateUrl: './combat-panel.component.html',
    styleUrl: './combat-panel.component.scss',
})
export class CombatPanelComponent extends CombatPanelBase {
    @ViewChild('leftIdleCanvas') protected override leftIdleCanvas?: ElementRef<HTMLCanvasElement>;
    @ViewChild('leftIdleVideo') protected override leftIdleVideo?: ElementRef<HTMLVideoElement>;
    @ViewChild('rightIdleCanvas') protected override rightIdleCanvas?: ElementRef<HTMLCanvasElement>;
    @ViewChild('rightIdleVideo') protected override rightIdleVideo?: ElementRef<HTMLVideoElement>;

    @Input({ required: true }) override combat!: CombatState;
    @Input() override currentPlayer?: PartyPlayer;
    @Input() override opponent?: PartyPlayer;
    @Input() override currentPlayerId: PlayerId | null = null;
    @Input() override selectedPosture: CombatPosture = CombatPosture.None;
    @Input() override hasSubmittedChoice = false;
    @Input() override opponentHasSubmittedChoice = false;
    @Input() override submissionStatusLabel = 'En attente de votre posture';
    @Input() override canChoosePosture = false;
    @Input() override playerRound?: CombatRoundPlayerResult;
    @Input() override opponentRound?: CombatRoundPlayerResult;

    @Output() override postureSelected = new EventEmitter<CombatPosture>();
    @Output() override roundAnimationCompleted = new EventEmitter<number>();
    @Output() override finishingAnimationCompleted = new EventEmitter<void>();
}
