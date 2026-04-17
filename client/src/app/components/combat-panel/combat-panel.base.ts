import { AfterViewInit, Directive, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { CharacterAnimationKey } from '@app/services/animation/character-animation-manager.types';
import { CombatPosture, CombatResult, CombatRollDetail, CombatRoundPlayerResult, PlayerId } from '@common/party';
import { CombatPanelAnimationSupport, FighterElements } from './combat-panel.support';

const CRITICAL_STANCE_TIMER_SECONDS = 5;
const FALLBACK_ONE_SHOT_DURATION_MS = 1400;

@Directive()
export abstract class CombatPanelBase extends CombatPanelAnimationSupport implements AfterViewInit, OnChanges, OnDestroy {
    get resultLabel(): string | null {
        const winnerId = this.combat.result?.winnerId;
        if (winnerId === undefined) return null;
        if (winnerId === this.currentPlayerId) return 'Victoire';
        if (winnerId === null) return 'Egalite';
        return 'Defaite';
    }
    get remainingSecondsLabel(): string {
        return `${this.displayedRemainingSeconds()}s`;
    }
    get isTimerCritical(): boolean {
        const remainingSeconds = this.displayedRemainingSeconds();
        return remainingSeconds <= CRITICAL_STANCE_TIMER_SECONDS && remainingSeconds > 0 && !this.combat.result;
    }
    get isAnimationLocked(): boolean {
        return this.animationLockCount > 0;
    }
    choosePosture(posture: CombatPosture): void {
        if (!this.canChoosePosture || this.isAnimationLocked) return;
        this.postureSelected.emit(posture);
    }
    formatPosture(posture: CombatPosture): string {
        switch (posture) {
            case CombatPosture.Offensive:
                return 'Offensive';
            case CombatPosture.Defensive:
                return 'Defensive';
            case CombatPosture.None:
                return 'Aucune';
            default:
                return 'Aucune';
        }
    }
    formatRollSummary(detail: CombatRollDetail): string {
        return `${detail.base} + ${detail.postureBonus} + ${detail.dice} + ${detail.penalty} = ${detail.total}`;
    }
    formatTime(at?: string): string {
        if (!at) return '';
        const date = new Date(at);
        if (Number.isNaN(date.getTime())) return '';
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        return `${hours}:${minutes}:${seconds}`;
    }
    formatCombatPostureLabel(posture: CombatPosture | undefined): string {
        if (posture === CombatPosture.Offensive) return 'Offensive';
        if (posture === CombatPosture.Defensive) return 'Defensive';
        return 'Aucune';
    }
    ngAfterViewInit(): void {
        void this.initializeCombatScene();
    }
    ngOnChanges(changes: SimpleChanges): void {
        if (changes.currentPlayer || changes.opponent) {
            this.refreshAnimationCachesForParticipants();
            void this.preloadAnimationSetsForParticipants();
        }
        if (!this.isSceneReady) return;
        if (changes.currentPlayer || changes.opponent) {
            this.syncIdleAnimationsForCurrentParticipants();
        }
        if (!changes.combat && !changes.playerRound && !changes.opponentRound) return;
        this.maybeQueueRoundAnimation();
        this.maybeQueueResultAnimation();
    }
    ngOnDestroy(): void {
        this.stopCombatScene();
    }

    protected async initializeCombatScene(): Promise<void> {
        const leftFighter = this.getFighter('left');
        const rightFighter = this.getFighter('right');
        if (!leftFighter || !rightFighter) return;
        await this.preloadAnimationSetsForParticipants();
        await Promise.all([
            this.setNamedAnimation(leftFighter, 'idle', true),
            this.setNamedAnimation(rightFighter, 'idle', true),
        ]);
        this.isSceneReady = true;
        this.restartRenderLoop('left');
        this.restartRenderLoop('right');
        this.maybeQueueRoundAnimation();
        this.maybeQueueResultAnimation();
    }

    protected syncIdleAnimationsForCurrentParticipants(): void {
        const leftFighter = this.getFighter('left');
        const rightFighter = this.getFighter('right');
        if (!leftFighter || !rightFighter) return;
        this.animationSequence = this.animationSequence.then(async () => {
            if (this.combat.result) return;
            await Promise.all([
                this.setNamedAnimation(leftFighter, 'idle', true),
                this.setNamedAnimation(rightFighter, 'idle', true),
            ]);
        });
    }

    protected maybeQueueRoundAnimation(): void {
        if (this.combat.result) return;
        const roundNumber = this.combat.lastRound?.round;
        if (!roundNumber || roundNumber === this.lastAnimatedRound) return;
        if (!this.playerRound || !this.opponentRound) return;
        this.lastAnimatedRound = roundNumber;
        this.animationSequence = this.animationSequence.then(async () => {
            this.freezeTimerDisplay();
            try {
                await this.playRoundSequence(this.playerRound as CombatRoundPlayerResult, this.opponentRound as CombatRoundPlayerResult);
                this.roundAnimationCompleted.emit(roundNumber);
            } finally {
                this.releaseTimerDisplay();
            }
        });
    }

    protected maybeQueueResultAnimation(): void {
        const result = this.combat.result;
        const resultKey = this.getResultKey(result);
        if (!result || !resultKey || resultKey === this.lastAnimatedResultKey) return;
        this.lastAnimatedResultKey = resultKey;
        this.animationSequence = this.animationSequence.then(async () => {
            this.freezeTimerDisplay();
            try {
                await this.playResultSequence(result);
            } finally {
                this.releaseTimerDisplay();
                this.finishingAnimationCompleted.emit();
            }
        });
    }

    protected async playRoundSequence(playerRound: CombatRoundPlayerResult, opponentRound: CombatRoundPlayerResult): Promise<void> {
        const playerFighter = this.getFighterForPlayer(playerRound.playerId);
        const opponentFighter = this.getFighterForPlayer(opponentRound.playerId);
        if (!playerFighter || !opponentFighter) return;
        if (playerRound.posture === CombatPosture.Offensive && opponentRound.posture === CombatPosture.Defensive) {
            await this.playAttackExchange(playerFighter, opponentFighter, playerRound.damageDealt, true);
        } else if (playerRound.posture === CombatPosture.Defensive && opponentRound.posture === CombatPosture.Offensive) {
            await this.playAttackExchange(opponentFighter, playerFighter, opponentRound.damageDealt, true);
        } else {
            await this.playAttackExchange(playerFighter, opponentFighter, playerRound.damageDealt);
            await this.playAttackExchange(opponentFighter, playerFighter, opponentRound.damageDealt);
        }
        await Promise.all([
            this.setNamedAnimation(playerFighter, 'idle', true),
            this.setNamedAnimation(opponentFighter, 'idle', true),
        ]);
    }

    protected getFighterForPlayer(playerId: PlayerId): FighterElements | null {
        if (playerId === this.currentPlayerId) {
            return this.getFighter('left');
        }
        return this.getFighter('right');
    }

    protected displayedRemainingSeconds(): number {
        return this.frozenRemainingSeconds ?? this.combat.remainingSeconds;
    }
    protected getResultKey(result?: CombatResult): string | null {
        if (!result) return null;
        return `${result.winnerId ?? 'none'}:${result.loserId ?? 'none'}:${result.endedByAbandon}`;
    }
    protected freezeTimerDisplay(): void {
        this.animationLockCount += 1;
        if (this.animationLockCount === 1) {
            this.frozenRemainingSeconds = this.combat.remainingSeconds;
        }
    }
    protected releaseTimerDisplay(): void {
        this.animationLockCount = Math.max(0, this.animationLockCount - 1);
        if (this.animationLockCount === 0) {
            this.frozenRemainingSeconds = null;
        }
    }

    protected async playAttackExchange(
        attacker: FighterElements,
        defender: FighterElements,
        damageDealt: number,
        forceDefenderHurt = false,
    ): Promise<void> {
        await this.playAnimationOnce(attacker, 'attack');
        await this.setNamedAnimation(attacker, 'idle', true);
        if (forceDefenderHurt || damageDealt > 0) {
            await this.playAnimationOnce(defender, 'hurt');
            await this.setNamedAnimation(defender, 'idle', true);
        }
    }

    protected async playResultSequence(result: CombatResult): Promise<void> {
        if (result.winnerId === null) {
            const leftFighter = this.getFighter('left');
            const rightFighter = this.getFighter('right');
            if (!leftFighter || !rightFighter) return;
            await Promise.all([
                this.playAnimationOnce(leftFighter, 'ko'),
                this.playAnimationOnce(rightFighter, 'ko'),
            ]);
            return;
        }
        const winnerFighter = this.getFighterForPlayer(result.winnerId);
        const loserFighter = result.loserId ? this.getFighterForPlayer(result.loserId) : null;
        if (!winnerFighter || !loserFighter) return;
        await Promise.all([
            this.playAnimationOnce(winnerFighter, 'victory'),
            this.playAnimationOnce(loserFighter, 'ko'),
        ]);
    }

    protected async setNamedAnimation(fighter: FighterElements, animation: CharacterAnimationKey, shouldLoop: boolean): Promise<void> {
        this.activeAnimationBySide[fighter.side] = animation;
        const animationSet = this.getAnimationSetForSide(fighter.side);
        const animationPath = animationSet[animation];
        await this.setAnimation(fighter, animationPath, shouldLoop);
    }
    protected async setAnimation(fighter: FighterElements, animationPath: string, shouldLoop: boolean): Promise<void> {
        const video = await this.ensurePreloadedAnimation(fighter.side, animationPath);
        if (video) {
            await this.activateAnimationVideo(fighter, video, shouldLoop);
            this.clearAvatarFallback(fighter.side);
            return;
        }
        this.applyAvatarFallback(fighter.side, this.getAnimationKeyFromPath(animationPath));
    }
    protected async playAnimationOnce(fighter: FighterElements, animation: CharacterAnimationKey): Promise<void> {
        await this.setNamedAnimation(fighter, animation, false);
        await new Promise<void>((resolve) => {
            const video = this.getActiveVideoForSide(fighter.side) ?? fighter.video;
            let resolved = false;
            const finish = () => {
                if (resolved) return;
                resolved = true;
                clearTimeout(fallbackTimeout);
                video.removeEventListener('ended', finish);
                resolve();
            };
            const fallbackTimeout = window.setTimeout(finish, FALLBACK_ONE_SHOT_DURATION_MS);
            video.addEventListener('ended', finish, { once: true });
        });
    }
}
