import { Directive, ElementRef, EventEmitter, inject } from '@angular/core';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { CharacterAnimationManagerService } from '@app/services/animation/character-animation-manager.service';
import { CharacterAnimationKey, CharacterAnimationSet } from '@app/services/animation/character-animation-manager.types';
import { appendCacheBuster, stripUrlSearchAndHash } from '@app/utils/asset-url.util';
import { applyGreenScreenMask } from '@app/utils/green-screen.util';
import { startVideoFrameLoop } from '@app/utils/video-frame-loop.util';
import { CombatPosture, CombatRoundPlayerResult, CombatState, PartyPlayer, PlayerId } from '@common/party';

const DEFAULT_PREVIEW_WIDTH = 320;
const DEFAULT_PREVIEW_HEIGHT = 180;
const MAX_PREVIEW_SIZE = 280;
const VIDEO_READY_TIMEOUT_MS = 3000;

export type FighterSide = 'left' | 'right';
export interface FighterElements {
    canvas: HTMLCanvasElement;
    side: FighterSide;
    video: HTMLVideoElement;
}
type FighterAnimationFallbackState = CharacterAnimationKey | null;
type FighterVideoMap = Record<FighterSide, Map<string, HTMLVideoElement>>;
type FighterActiveVideoMap = Record<FighterSide, HTMLVideoElement | null>;

@Directive()
export abstract class CombatPanelAnimationSupport {
    protected readonly characterAnimationManager = inject(CharacterAnimationManagerService);
    protected readonly animationPreloadService = inject(AnimationPreloadService);
    protected leftIdleCanvas?: ElementRef<HTMLCanvasElement>;
    protected leftIdleVideo?: ElementRef<HTMLVideoElement>;
    protected rightIdleCanvas?: ElementRef<HTMLCanvasElement>;
    protected rightIdleVideo?: ElementRef<HTMLVideoElement>;
    combat!: CombatState;
    currentPlayer?: PartyPlayer;
    opponent?: PartyPlayer;
    currentPlayerId: PlayerId | null = null;
    selectedPosture: CombatPosture = CombatPosture.None;
    hasSubmittedChoice = false;
    opponentHasSubmittedChoice = false;
    submissionStatusLabel = 'En attente de votre posture';
    canChoosePosture = false;
    playerRound?: CombatRoundPlayerResult;
    opponentRound?: CombatRoundPlayerResult;
    postureSelected!: EventEmitter<CombatPosture>;
    roundAnimationCompleted!: EventEmitter<number>;
    finishingAnimationCompleted!: EventEmitter<void>;
    readonly combatPostures = CombatPosture;
    protected isSceneReady = false;
    protected animationSequence: Promise<void> = Promise.resolve();
    protected lastAnimatedRound: number | null = null;
    protected lastAnimatedResultKey: string | null = null;
    protected animationLockCount = 0;
    protected frozenRemainingSeconds: number | null = null;
    protected readonly activeAnimationBySide: Record<FighterSide, CharacterAnimationKey> = { left: 'idle', right: 'idle' };
    private readonly avatarFallbackStates: Record<FighterSide, FighterAnimationFallbackState> = { left: null, right: null };
    private readonly preloadedVideosBySide: FighterVideoMap = { left: new Map(), right: new Map() };
    private readonly activeVideosBySide: FighterActiveVideoMap = { left: null, right: null };
    private readonly canvasContextsBySide: Record<FighterSide, CanvasRenderingContext2D | null> = { left: null, right: null };
    private readonly renderLoopStopsBySide: Record<FighterSide, (() => void) | null> = { left: null, right: null };
    private readonly preloadPromisesBySideAndPath = new Map<string, Promise<HTMLVideoElement | null>>();
    private readonly cachedAvatarPathsBySide: Record<FighterSide, string | null> = { left: null, right: null };

    get idleAnimationPath(): string {
        return this.getAnimationSetForSide('left').idle;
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
    shouldMirrorFallback(side: FighterSide): boolean {
        return this.shouldMirrorSide(side);
    }

    protected getFighter(side: FighterSide): FighterElements | null {
        if (side === 'left') {
            const leftCanvas = this.leftIdleCanvas?.nativeElement;
            const leftVideo = this.leftIdleVideo?.nativeElement;
            return leftCanvas && leftVideo ? { canvas: leftCanvas, side, video: this.activeVideosBySide.left ?? leftVideo } : null;
        }
        const rightCanvas = this.rightIdleCanvas?.nativeElement;
        const rightVideo = this.rightIdleVideo?.nativeElement;
        return rightCanvas && rightVideo ? { canvas: rightCanvas, side, video: this.activeVideosBySide.right ?? rightVideo } : null;
    }
    protected drawFighter(fighter: FighterElements | null, context: CanvasRenderingContext2D | null): void {
        if (!fighter || !context) return;
        const { canvas, side, video } = fighter;
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth <= 0 || video.videoHeight <= 0) return;
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.save();
        if (this.shouldMirrorSide(side)) {
            context.translate(canvas.width, 0);
            context.scale(-1, 1);
        }
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        context.restore();
        this.removeGreenScreen(context, canvas, side);
    }
    protected stopCombatScene(): void {
        for (const side of ['left', 'right'] as const) {
            this.stopRenderLoop(side);
        }
        for (const fighter of [this.getFighter('left'), this.getFighter('right')]) {
            if (!fighter) continue;
            fighter.video.defaultMuted = true;
            fighter.video.muted = true;
            fighter.video.volume = 0;
            fighter.video.pause();
            fighter.video.currentTime = 0;
        }
        for (const side of ['left', 'right'] as const) {
            this.activeVideosBySide[side] = null;
            for (const [animationPath, video] of this.preloadedVideosBySide[side].entries()) {
                this.releaseManagedVideo(animationPath, video);
            }
            this.preloadedVideosBySide[side].clear();
        }
    }

    protected getAnimationSetForSide(side: FighterSide): CharacterAnimationSet {
        if (side === 'left') {
            return this.characterAnimationManager.getAnimationsForPlayer(this.currentPlayer);
        }
        return this.characterAnimationManager.getAnimationsForPlayer(this.opponent);
    }
    protected getAnimationKeyFromPath(animationPath: string): CharacterAnimationKey {
        const normalizedPath = stripUrlSearchAndHash(animationPath).toLowerCase();
        if (normalizedPath.endsWith('/attack.webm')) return 'attack';
        if (normalizedPath.endsWith('/hurt.webm')) return 'hurt';
        if (normalizedPath.endsWith('/ko.webm')) return 'ko';
        if (normalizedPath.endsWith('/koed.webm')) return 'ko';
        if (normalizedPath.endsWith('/celebrate.webm')) return 'victory';
        if (normalizedPath.endsWith('/celebration.webm')) return 'victory';
        if (normalizedPath.endsWith('/victory.webm')) return 'victory';
        return 'idle';
    }
    protected applyAvatarFallback(side: FighterSide, animation: CharacterAnimationKey): void {
        this.avatarFallbackStates[side] = animation;
    }
    protected clearAvatarFallback(side: FighterSide): void {
        this.avatarFallbackStates[side] = null;
    }
    shouldMirrorSide(side: FighterSide): boolean {
        const avatarPath = this.getAvatarPathForSide(side);
        return this.characterAnimationManager.shouldMirrorAnimationForSide(avatarPath, this.activeAnimationBySide[side], side);
    }
    protected async loadAnimation(video: HTMLVideoElement, canvas: HTMLCanvasElement, animationPath: string, shouldLoop: boolean): Promise<boolean> {
        const didLoad = await this.tryLoadAnimation(video, canvas, animationPath, shouldLoop);
        if (didLoad) return true;
        return this.tryLoadAnimation(video, canvas, appendCacheBuster(animationPath), shouldLoop);
    }
    protected async tryLoadAnimation(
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
        if (!isReady) return false;
        this.resizePreviewCanvas(video, canvas);
        video.currentTime = 0;
        await video.play().catch(() => undefined);
        return true;
    }
    protected refreshAnimationCachesForParticipants(): void {
        for (const side of ['left', 'right'] as const) {
            const avatarPath = this.getAvatarPathForSide(side);
            if (this.cachedAvatarPathsBySide[side] === avatarPath) continue;
            this.cachedAvatarPathsBySide[side] = avatarPath;
            this.activeVideosBySide[side]?.pause();
            this.activeVideosBySide[side] = null;
            this.stopRenderLoop(side);
            for (const [animationPath, video] of this.preloadedVideosBySide[side].entries()) {
                this.releaseManagedVideo(animationPath, video);
            }
            this.preloadedVideosBySide[side].clear();
        }
    }
    protected async preloadAnimationSetsForParticipants(): Promise<void> {
        await Promise.all([this.preloadAnimationSetForSide('left'), this.preloadAnimationSetForSide('right')]);
    }
    protected async preloadAnimationSetForSide(side: FighterSide): Promise<void> {
        const animationSet = this.getAnimationSetForSide(side);
        const uniquePaths = [...new Set(Object.values(animationSet))];
        await Promise.all(uniquePaths.map((animationPath) => this.ensurePreloadedAnimation(side, animationPath)));
    }
    protected async ensurePreloadedAnimation(side: FighterSide, animationPath: string): Promise<HTMLVideoElement | null> {
        const normalizedPath = stripUrlSearchAndHash(animationPath);
        const existingVideo = this.preloadedVideosBySide[side].get(normalizedPath);
        if (existingVideo) return existingVideo;
        const preloadKey = `${side}:${normalizedPath}`;
        const existingPromise = this.preloadPromisesBySideAndPath.get(preloadKey);
        if (existingPromise) return existingPromise;
        const preloadPromise = this.animationPreloadService.acquireAnimationVideo(normalizedPath)
            .then(async (sharedVideo) => sharedVideo ?? this.primeAnimationVideo(normalizedPath))
            .then((video) => {
                if (video) {
                    this.preloadedVideosBySide[side].set(normalizedPath, video);
                }
                return video;
            })
            .finally(() => {
                this.preloadPromisesBySideAndPath.delete(preloadKey);
            });
        this.preloadPromisesBySideAndPath.set(preloadKey, preloadPromise);
        return preloadPromise;
    }
    protected async primeAnimationVideo(animationPath: string): Promise<HTMLVideoElement | null> {
        const video = this.createManagedVideo();
        const preloadCanvas = document.createElement('canvas');
        const isReady = await this.loadAnimation(video, preloadCanvas, animationPath, true);
        if (isReady) {
            video.pause();
            video.currentTime = 0;
            return video;
        }
        this.disposeLocalVideo(video);
        return null;
    }
    protected async activateAnimationVideo(fighter: FighterElements, video: HTMLVideoElement, shouldLoop: boolean): Promise<void> {
        const previousVideo = this.activeVideosBySide[fighter.side];
        if (previousVideo && previousVideo !== video) {
            previousVideo.pause();
        }
        this.configureManagedVideo(video);
        video.loop = shouldLoop;
        this.resizePreviewCanvas(video, fighter.canvas);
        video.currentTime = 0;
        this.activeVideosBySide[fighter.side] = video;
        const context = this.getCanvasContext(fighter.side, fighter.canvas);
        if (context) {
            this.drawFighter(this.getFighter(fighter.side), context);
        }
        await video.play().catch(() => undefined);
        this.restartRenderLoop(fighter.side);
    }
    private createManagedVideo(): HTMLVideoElement {
        const video = document.createElement('video');
        this.configureManagedVideo(video);
        return video;
    }
    private configureManagedVideo(video: HTMLVideoElement): void {
        video.defaultMuted = true;
        video.muted = true;
        video.volume = 0;
        video.playsInline = true;
        video.preload = 'auto';
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
    }
    private releaseManagedVideo(animationPath: string, video: HTMLVideoElement): void {
        this.animationPreloadService.releaseAnimationVideo(animationPath, video);
    }
    private disposeLocalVideo(video: HTMLVideoElement): void {
        video.pause();
        video.removeAttribute('src');
        video.load();
    }
    private getAvatarPathForSide(side: FighterSide): string | null {
        return side === 'left' ? this.currentPlayer?.attributes.avatar ?? null : this.opponent?.attributes.avatar ?? null;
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
    private resizePreviewCanvas(video: HTMLVideoElement, canvas: HTMLCanvasElement): boolean {
        const sourceWidth = Math.max(1, video.videoWidth || DEFAULT_PREVIEW_WIDTH);
        const sourceHeight = Math.max(1, video.videoHeight || DEFAULT_PREVIEW_HEIGHT);
        const scale = Math.min(1, MAX_PREVIEW_SIZE / Math.max(sourceWidth, sourceHeight));
        const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
        const targetHeight = Math.max(1, Math.round(sourceHeight * scale));
        if (canvas.width === targetWidth && canvas.height === targetHeight) {
            return false;
        }
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        return true;
    }
    private removeGreenScreen(context: CanvasRenderingContext2D, canvas: HTMLCanvasElement, side: FighterSide): void {
        applyGreenScreenMask(context, canvas, {
            preserveForegroundGreens: this.characterAnimationManager.shouldPreserveForegroundGreens(this.getAvatarPathForSide(side)),
        });
    }
    protected restartRenderLoop(side: FighterSide): void {
        this.stopRenderLoop(side);
        const fighter = this.getFighter(side);
        if (!fighter) return;
        const context = this.getCanvasContext(side, fighter.canvas);
        if (!context) return;
        this.renderLoopStopsBySide[side] = startVideoFrameLoop(fighter.video, () => this.drawFighter(this.getFighter(side), context));
    }
    protected getActiveVideoForSide(side: FighterSide): HTMLVideoElement | null {
        return this.activeVideosBySide[side];
    }
    private stopRenderLoop(side: FighterSide): void {
        this.renderLoopStopsBySide[side]?.();
        this.renderLoopStopsBySide[side] = null;
    }
    private getCanvasContext(side: FighterSide, canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
        const existingContext = this.canvasContextsBySide[side];
        if (existingContext) return existingContext;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return null;
        this.canvasContextsBySide[side] = context;
        return context;
    }
}
