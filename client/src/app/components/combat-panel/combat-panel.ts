/* eslint-disable max-lines */
import { CommonModule } from '@angular/common';
import {
    AfterViewInit,
    Component,
    ElementRef,
    EventEmitter,
    inject,
    Input,
    OnChanges,
    OnDestroy,
    Output,
    SimpleChanges,
    ViewChild,
} from '@angular/core';
import {
    CharacterAnimationKey,
    CharacterAnimationManagerService,
    CharacterAnimationSet,
} from '@app/services/animation/character-animation-manager.service';
import { CombatPosture, CombatResult, CombatRoundPlayerResult, CombatState, PartyPlayer, PlayerId } from '@common/party';

const CRITICAL_STANCE_TIMER_SECONDS = 5;
const DEFAULT_PREVIEW_WIDTH = 320;
const DEFAULT_PREVIEW_HEIGHT = 180;
const MAX_PREVIEW_SIZE = 280;
const RGBA_CHANNEL_COUNT = 4;
const ALPHA_CHANNEL_OFFSET = 3;
const GREEN_SCREEN_THRESHOLD = 80;
const GREEN_SCREEN_ADVANTAGE = 35;
const GREEN_EDGE_THRESHOLD = 70;
const GREEN_EDGE_ADVANTAGE = 15;
const GREEN_RED_RATIO = 1.2;
const GREEN_BLUE_RATIO = 1.15;
const GREEN_EDGE_ALPHA_MULTIPLIER = 3;
const FALLBACK_ONE_SHOT_DURATION_MS = 1400;
const VIDEO_READY_TIMEOUT_MS = 3000;

type FighterSide = 'left' | 'right';

interface FighterElements {
    canvas: HTMLCanvasElement;
    side: FighterSide;
    video: HTMLVideoElement;
}

type FighterAnimationFallbackState = CharacterAnimationKey | null;

@Component({
    selector: 'app-combat-panel',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './combat-panel.html',
    styleUrl: './combat-panel.scss',
})
export class CombatPanelComponent implements AfterViewInit, OnChanges, OnDestroy {
    private readonly characterAnimationManager = inject(CharacterAnimationManagerService);

    @ViewChild('leftIdleCanvas') private leftIdleCanvas?: ElementRef<HTMLCanvasElement>;
    @ViewChild('leftIdleVideo') private leftIdleVideo?: ElementRef<HTMLVideoElement>;
    @ViewChild('rightIdleCanvas') private rightIdleCanvas?: ElementRef<HTMLCanvasElement>;
    @ViewChild('rightIdleVideo') private rightIdleVideo?: ElementRef<HTMLVideoElement>;

    @Input({ required: true }) combat!: CombatState;
    @Input() currentPlayer?: PartyPlayer;
    @Input() opponent?: PartyPlayer;
    @Input() currentPlayerId: PlayerId | null = null;
    @Input() selectedPosture: CombatPosture = CombatPosture.None;
    @Input() hasSubmittedChoice = false;
    @Input() canChoosePosture = false;
    @Input() playerRound?: CombatRoundPlayerResult;
    @Input() opponentRound?: CombatRoundPlayerResult;

    @Output() postureSelected = new EventEmitter<CombatPosture>();
    @Output() finishingAnimationCompleted = new EventEmitter<void>();

    readonly combatPostures = CombatPosture;

    get idleAnimationPath(): string {
        return this.getAnimationSetForSide('left').idle;
    }

    private isSceneReady = false;
    private renderLoopId: number | null = null;
    private animationSequence = Promise.resolve();
    private lastAnimatedRound: number | null = null;
    private lastAnimatedResultKey: string | null = null;
    private animationLockCount = 0;
    private frozenRemainingSeconds: number | null = null;
    private readonly avatarFallbackStates: Record<FighterSide, FighterAnimationFallbackState> = {
        left: null,
        right: null,
    };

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
    ngAfterViewInit(): void {
        void this.initializeCombatScene();
    }
    ngOnChanges(changes: SimpleChanges): void {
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

    private async initializeCombatScene(): Promise<void> {
        const leftFighter = this.getFighter('left');
        const rightFighter = this.getFighter('right');
        if (!leftFighter || !rightFighter) return;

        await Promise.all([
            this.setNamedAnimation(leftFighter, 'idle', true),
            this.setNamedAnimation(rightFighter, 'idle', true),
        ]);

        this.isSceneReady = true;
        this.startRenderLoop();
        this.maybeQueueRoundAnimation();
        this.maybeQueueResultAnimation();
    }

    private syncIdleAnimationsForCurrentParticipants(): void {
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

    private getFighter(side: FighterSide): FighterElements | null {
        if (side === 'left') {
            const leftCanvas = this.leftIdleCanvas?.nativeElement;
            const leftVideo = this.leftIdleVideo?.nativeElement;
            return leftCanvas && leftVideo ? { canvas: leftCanvas, side, video: leftVideo } : null;
        }

        const rightCanvas = this.rightIdleCanvas?.nativeElement;
        const rightVideo = this.rightIdleVideo?.nativeElement;
        return rightCanvas && rightVideo ? { canvas: rightCanvas, side, video: rightVideo } : null;
    }

    private startRenderLoop(): void {
        if (this.renderLoopId !== null) return;

        const drawFrame = () => {
            this.drawFighter(this.getFighter('left'));
            this.drawFighter(this.getFighter('right'));
            this.renderLoopId = requestAnimationFrame(drawFrame);
        };

        this.renderLoopId = requestAnimationFrame(drawFrame);
    }

    private drawFighter(fighter: FighterElements | null): void {
        if (!fighter) return;

        const { canvas, side, video } = fighter;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return;
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth <= 0 || video.videoHeight <= 0) return;

        context.clearRect(0, 0, canvas.width, canvas.height);
        context.save();
        if (side === 'left') {
            context.translate(canvas.width, 0);
            context.scale(-1, 1);
        }
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        context.restore();
        this.removeGreenScreen(context, canvas);
    }

    private stopCombatScene(): void {
        if (this.renderLoopId !== null) {
            cancelAnimationFrame(this.renderLoopId);
            this.renderLoopId = null;
        }

        for (const fighter of [this.getFighter('left'), this.getFighter('right')]) {
            if (!fighter) continue;
            fighter.video.defaultMuted = true;
            fighter.video.muted = true;
            fighter.video.volume = 0;
            fighter.video.pause();
            fighter.video.currentTime = 0;
        }
    }

    private maybeQueueRoundAnimation(): void {
        if (this.combat.result) return;

        const roundNumber = this.combat.lastRound?.round;
        if (!roundNumber || roundNumber === this.lastAnimatedRound) return;
        if (!this.playerRound || !this.opponentRound) return;

        this.lastAnimatedRound = roundNumber;
        this.freezeTimerDisplay();
        this.animationSequence = this.animationSequence.then(async () => {
            try {
                await this.playRoundSequence(this.playerRound as CombatRoundPlayerResult, this.opponentRound as CombatRoundPlayerResult);
            } finally {
                this.releaseTimerDisplay();
            }
        });
    }

    private maybeQueueResultAnimation(): void {
        const result = this.combat.result;
        const resultKey = this.getResultKey(result);
        if (!result || !resultKey || resultKey === this.lastAnimatedResultKey) return;

        this.lastAnimatedResultKey = resultKey;
        this.freezeTimerDisplay();
        this.animationSequence = this.animationSequence.then(async () => {
            try {
                await this.playResultSequence(result);
            } finally {
                this.releaseTimerDisplay();
                this.finishingAnimationCompleted.emit();
            }
        });
    }

    private async playRoundSequence(playerRound: CombatRoundPlayerResult, opponentRound: CombatRoundPlayerResult): Promise<void> {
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

    private getFighterForPlayer(playerId: PlayerId): FighterElements | null {
        if (playerId === this.currentPlayerId) {
            return this.getFighter('left');
        }
        return this.getFighter('right');
    }

    private displayedRemainingSeconds(): number {
        return this.frozenRemainingSeconds ?? this.combat.remainingSeconds;
    }

    private getResultKey(result?: CombatResult): string | null {
        if (!result) return null;
        return `${result.winnerId ?? 'none'}:${result.loserId ?? 'none'}:${result.endedByAbandon}`;
    }

    private freezeTimerDisplay(): void {
        this.animationLockCount += 1;
        if (this.animationLockCount === 1) {
            this.frozenRemainingSeconds = this.combat.remainingSeconds;
        }
    }

    private releaseTimerDisplay(): void {
        this.animationLockCount = Math.max(0, this.animationLockCount - 1);
        if (this.animationLockCount === 0) {
            this.frozenRemainingSeconds = null;
        }
    }

    private async playAttackExchange(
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

    private async playResultSequence(result: CombatResult): Promise<void> {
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

    private async setNamedAnimation(fighter: FighterElements, animation: CharacterAnimationKey, shouldLoop: boolean): Promise<void> {
        const animationSet = this.getAnimationSetForSide(fighter.side);
        const animationPath = animationSet[animation];
        await this.setAnimation(fighter, animationPath, shouldLoop);
    }

    private async setAnimation(fighter: FighterElements, animationPath: string, shouldLoop: boolean): Promise<void> {
        const { canvas, video } = fighter;

        const didLoad = await this.loadAnimation(video, canvas, animationPath, shouldLoop);
        if (didLoad) {
            this.clearAvatarFallback(fighter.side);
            return;
        }

        this.applyAvatarFallback(fighter.side, this.getAnimationKeyFromPath(animationPath));
    }

    private async playAnimationOnce(fighter: FighterElements, animation: CharacterAnimationKey): Promise<void> {
        await this.setNamedAnimation(fighter, animation, false);

        await new Promise<void>((resolve) => {
            const video = fighter.video;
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

    private getAnimationSetForSide(side: FighterSide): CharacterAnimationSet {
        if (side === 'left') {
            return this.characterAnimationManager.getAnimationsForPlayer(this.currentPlayer);
        }

        return this.characterAnimationManager.getAnimationsForPlayer(this.opponent);
    }

    private getAnimationKeyFromPath(animationPath: string): CharacterAnimationKey {
        const normalizedPath = animationPath.toLowerCase();
        if (normalizedPath.endsWith('/attack.webm')) return 'attack';
        if (normalizedPath.endsWith('/hurt.webm')) return 'hurt';
        if (normalizedPath.endsWith('/koed.webm')) return 'ko';
        if (normalizedPath.endsWith('/victory.webm')) return 'victory';
        return 'idle';
    }

    private applyAvatarFallback(side: FighterSide, animation: CharacterAnimationKey): void {
        this.avatarFallbackStates[side] = animation;
    }

    private clearAvatarFallback(side: FighterSide): void {
        this.avatarFallbackStates[side] = null;
    }

    isAvatarFallbackVisible(side: FighterSide): boolean {
        return this.avatarFallbackStates[side] !== null;
    }

    getAvatarFallbackPath(side: FighterSide): string | null {
        const player = side === 'left' ? this.currentPlayer : this.opponent;
        return player?.attributes.avatar ?? null;
    }

    getAvatarFallbackAnimation(side: FighterSide): CharacterAnimationKey {
        return this.avatarFallbackStates[side] ?? 'idle';
    }

    private async loadAnimation(
        video: HTMLVideoElement,
        canvas: HTMLCanvasElement,
        animationPath: string,
        shouldLoop: boolean,
    ): Promise<boolean> {
        video.defaultMuted = true;
        video.muted = true;
        video.volume = 0;
        video.loop = shouldLoop;
        video.pause();
        video.src = animationPath;
        video.load();

        const isReady = await this.waitForVideoReady(video);
        if (!isReady) {
            return false;
        }

        this.resizePreviewCanvas(video, canvas);
        video.currentTime = 0;
        await video.play().catch(() => undefined);
        return true;
    }

    private async waitForVideoReady(video: HTMLVideoElement): Promise<boolean> {
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return true;

        return new Promise<boolean>((resolve) => {
            const timeoutId = window.setTimeout(() => {
                video.removeEventListener('loadeddata', onReady);
                video.removeEventListener('error', onError);
                resolve(video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
            }, VIDEO_READY_TIMEOUT_MS);

            const onReady = () => {
                clearTimeout(timeoutId);
                video.removeEventListener('loadeddata', onReady);
                video.removeEventListener('error', onError);
                resolve(true);
            };

            const onError = () => {
                clearTimeout(timeoutId);
                video.removeEventListener('loadeddata', onReady);
                video.removeEventListener('error', onError);
                resolve(false);
            };

            video.addEventListener('loadeddata', onReady, { once: true });
            video.addEventListener('error', onError, { once: true });
        });
    }

    private resizePreviewCanvas(video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
        const sourceWidth = Math.max(1, video.videoWidth || DEFAULT_PREVIEW_WIDTH);
        const sourceHeight = Math.max(1, video.videoHeight || DEFAULT_PREVIEW_HEIGHT);
        const scale = Math.min(1, MAX_PREVIEW_SIZE / Math.max(sourceWidth, sourceHeight));

        canvas.width = Math.max(1, Math.round(sourceWidth * scale));
        canvas.height = Math.max(1, Math.round(sourceHeight * scale));
    }

    private removeGreenScreen(context: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
        const frame = context.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = frame.data;

        for (let index = 0; index < pixels.length; index += RGBA_CHANNEL_COUNT) {
            const red = pixels[index];
            const green = pixels[index + 1];
            const blue = pixels[index + 2];
            const alphaIndex = index + ALPHA_CHANNEL_OFFSET;

            const greenAdvantage = green - Math.max(red, blue);
            const isStrongGreen = green > GREEN_SCREEN_THRESHOLD
                && greenAdvantage > GREEN_SCREEN_ADVANTAGE
                && green > red * GREEN_RED_RATIO
                && green > blue * GREEN_BLUE_RATIO;
            if (isStrongGreen) {
                pixels[alphaIndex] = 0;
                continue;
            }

            const isGreenEdge = green > GREEN_EDGE_THRESHOLD && greenAdvantage > GREEN_EDGE_ADVANTAGE;
            if (isGreenEdge) {
                pixels[alphaIndex] = Math.max(0, pixels[alphaIndex] - greenAdvantage * GREEN_EDGE_ALPHA_MULTIPLIER);
            }
        }

        context.putImageData(frame, 0, 0);
    }
}
