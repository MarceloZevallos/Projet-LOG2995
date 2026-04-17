import { CombatPosture } from '@common/party';
import {
    createCombatState,
    createPlayer,
    setupCombatPanelTest,
    type CombatPanelTestContext,
} from './combat-panel.spec.helpers';

const PREVIEW_SIDE = 96;

describe('CombatPanelComponent', () => {
    let context: CombatPanelTestContext;

    beforeEach(async () => {
        context = await setupCombatPanelTest();
    });

    it('should create', () => {
        context.fixture.detectChanges();
        expect(context.component).toBeTruthy();
    });

    it('should display the current and opponent health near the combat portraits', () => {
        context.fixture.detectChanges();
        const hostElement = context.fixture.nativeElement as HTMLElement;
        const healthBadges = [...hostElement.querySelectorAll('.combat-scene__health')].map((element) =>
            element.textContent?.replace(/\s+/g, ' ').trim(),
        );

        expect(healthBadges).toEqual(['PV 4/4', 'PV 4/4']);
    });

    it('should emit a posture when the player can still choose', () => {
        context.component.canChoosePosture = true;
        const emitSpy = spyOn(context.component.postureSelected, 'emit');

        context.component.choosePosture(CombatPosture.Offensive);

        expect(emitSpy).toHaveBeenCalledWith(CombatPosture.Offensive);
    });

    it('should expose the correct result label for the current player', () => {
        context.component.combat = createCombatState({ winnerId: 'p1', loserId: 'p2', endedByAbandon: false });

        expect(context.component.resultLabel).toBe('Victoire');
    });

    it('should mark the timer as critical when five seconds or less remain', () => {
        context.component.combat = createCombatState();
        context.component.combat.remainingSeconds = 5;

        expect(context.component.remainingSecondsLabel).toBe('5s');
        expect(context.component.isTimerCritical).toBeTrue();
    });

    it('should display readable posture labels in the overview', () => {
        context.component.selectedPosture = CombatPosture.Offensive;
        context.fixture.detectChanges();
        const hostElement = context.fixture.nativeElement as HTMLElement;
        const summaryText = hostElement.querySelector('.combat-overview')?.textContent ?? '';

        expect(summaryText).toContain('Posture choisie');
        expect(summaryText).toContain('Offensive');
    });

    it('should display submission states for both participants', () => {
        context.component.hasSubmittedChoice = true;
        context.component.opponentHasSubmittedChoice = false;
        context.component.submissionStatusLabel = "En attente de l'adversaire";
        context.fixture.detectChanges();
        const hostElement = context.fixture.nativeElement as HTMLElement;
        const summaryText = hostElement.querySelector('.combat-overview')?.textContent ?? '';

        expect(summaryText).toContain('Vous');
        expect(summaryText).toContain('Envoye');
        expect(summaryText).toContain('Adversaire');
        expect(summaryText).toContain('En attente');
        expect(summaryText).toContain("En attente de l'adversaire");
    });

    it('should freeze the displayed timer while an animation is running', () => {
        const privateApi = context.component as unknown as {
            freezeTimerDisplay: () => void;
            releaseTimerDisplay: () => void;
        };
        context.component.combat = createCombatState();
        context.component.combat.remainingSeconds = 9;
        context.fixture.detectChanges();
        privateApi.freezeTimerDisplay();
        context.fixture.changeDetectorRef.detectChanges();
        context.component.combat.remainingSeconds = 4;

        expect(context.component.remainingSecondsLabel).toBe('9s');
        expect(context.component.isTimerCritical).toBeFalse();
        expect((context.fixture.nativeElement as HTMLElement).querySelector('.combat-animation-status')).not.toBeNull();

        privateApi.releaseTimerDisplay();
        context.fixture.changeDetectorRef.detectChanges();

        expect(context.component.remainingSecondsLabel).toBe('4s');
        expect(context.component.isTimerCritical).toBeTrue();
        expect((context.fixture.nativeElement as HTMLElement).querySelector('.combat-animation-status')).toBeNull();
    });

    it('should expose the idle animation used in the combat scene', () => {
        expect(context.component.idleAnimationPath).toBe('assets/animations/ares/Idle.webm');
    });

    it('should resolve the opponent animation pack from the opponent avatar', () => {
        const privateApi = context.component as unknown as {
            getAnimationSetForSide: (side: 'left' | 'right') => { idle: string };
        };
        context.component.opponent = createPlayer('Athena', 'p2');

        expect(privateApi.getAnimationSetForSide('right').idle).toBe('assets/animations/athena/idle.webm');
    });

    it('should show the selected avatar fallback when the animation file cannot be loaded', async () => {
        const privateApi = context.component as unknown as {
            isAvatarFallbackVisible: (side: 'left' | 'right') => boolean;
            loadAnimation: () => Promise<boolean>;
            setNamedAnimation: (
                fighter: { canvas: HTMLCanvasElement; side: 'left' | 'right'; video: HTMLVideoElement },
                animation: string,
                shouldLoop: boolean,
            ) => Promise<void>;
        };
        const rightFighter = {
            canvas: document.createElement('canvas'),
            side: 'right' as const,
            video: document.createElement('video'),
        };
        spyOn(privateApi, 'loadAnimation').and.returnValue(Promise.resolve(false));

        await privateApi.setNamedAnimation(rightFighter, 'idle', true);

        expect(privateApi.isAvatarFallbackVisible('right')).toBeTrue();
    });

    it('should retry a failed animation load once with a cache-busting url', async () => {
        const privateApi = context.component as unknown as {
            loadAnimation: (
                video: HTMLVideoElement,
                canvas: HTMLCanvasElement,
                animationPath: string,
                shouldLoop: boolean,
            ) => Promise<boolean>;
            resizePreviewCanvas: (video: HTMLVideoElement, canvas: HTMLCanvasElement) => void;
            tryLoadAnimation: (
                video: HTMLVideoElement,
                canvas: HTMLCanvasElement,
                animationPath: string,
                shouldLoop: boolean,
            ) => Promise<boolean>;
        };
        const video = document.createElement('video');
        const canvas = document.createElement('canvas');
        spyOn(privateApi, 'tryLoadAnimation').and.returnValues(Promise.resolve(false), Promise.resolve(true));
        spyOn(video, 'play').and.returnValue(Promise.resolve());
        spyOn(privateApi, 'resizePreviewCanvas').and.callFake(() => undefined);

        const didLoad = await privateApi.loadAnimation(video, canvas, 'assets/animations/apollo/idle.webm', true);

        expect(didLoad).toBeTrue();
        expect(privateApi.tryLoadAnimation).toHaveBeenCalledTimes(2);
        expect(privateApi.tryLoadAnimation).toHaveBeenCalledWith(video, canvas, 'assets/animations/apollo/idle.webm', true);
        expect(privateApi.tryLoadAnimation).toHaveBeenCalledWith(
            video,
            canvas,
            jasmine.stringMatching(/^assets\/animations\/apollo\/idle\.webm\?retry=/),
            true,
        );
    });

    it('should reuse the shared preloaded animation video before falling back to a local load', async () => {
        const privateApi = context.component as unknown as {
            ensurePreloadedAnimation: (side: 'left' | 'right', animationPath: string) => Promise<HTMLVideoElement | null>;
            primeAnimationVideo: (animationPath: string) => Promise<HTMLVideoElement | null>;
        };
        const sharedVideo = document.createElement('video');
        context.animationPreloadServiceSpy.acquireAnimationVideo.and.returnValue(Promise.resolve(sharedVideo));
        const localPrimeSpy = spyOn(privateApi, 'primeAnimationVideo').and.returnValue(Promise.resolve(null));

        const resolvedVideo = await privateApi.ensurePreloadedAnimation('left', 'assets/animations/ares/Attack.webm');

        expect(resolvedVideo).toBe(sharedVideo);
        expect(context.animationPreloadServiceSpy.acquireAnimationVideo).toHaveBeenCalledWith('assets/animations/ares/Attack.webm');
        expect(localPrimeSpy).not.toHaveBeenCalled();
    });

    it('should reuse a preloaded video when switching animations', async () => {
        const privateApi = context.component as unknown as {
            activeVideosBySide: { left: HTMLVideoElement | null; right: HTMLVideoElement | null };
            ensurePreloadedAnimation: (side: 'left' | 'right', animationPath: string) => Promise<HTMLVideoElement | null>;
            setAnimation: (
                fighter: { canvas: HTMLCanvasElement; side: 'left' | 'right'; video: HTMLVideoElement },
                animationPath: string,
                shouldLoop: boolean,
            ) => Promise<void>;
        };
        const preloadedVideo = document.createElement('video');
        const fighter = {
            canvas: document.createElement('canvas'),
            side: 'left' as const,
            video: document.createElement('video'),
        };
        Object.defineProperty(preloadedVideo, 'videoWidth', { value: 64, configurable: true });
        Object.defineProperty(preloadedVideo, 'videoHeight', { value: 64, configurable: true });
        spyOn(privateApi, 'ensurePreloadedAnimation').and.returnValue(Promise.resolve(preloadedVideo));
        spyOn(preloadedVideo, 'play').and.returnValue(Promise.resolve());

        await privateApi.setAnimation(fighter, 'assets/animations/ares/Attack.webm', true);

        expect(privateApi.activeVideosBySide.left).toBe(preloadedVideo);
        expect(preloadedVideo.play).toHaveBeenCalled();
    });

    it('should resolve one-shot animations from the active preloaded video end event', async () => {
        const privateApi = context.component as unknown as {
            activeVideosBySide: { left: HTMLVideoElement | null; right: HTMLVideoElement | null };
            playAnimationOnce: (
                fighter: { canvas: HTMLCanvasElement; side: 'left' | 'right'; video: HTMLVideoElement },
                animation: 'attack' | 'hurt' | 'idle' | 'ko' | 'victory',
            ) => Promise<void>;
            setNamedAnimation: (
                fighter: { canvas: HTMLCanvasElement; side: 'left' | 'right'; video: HTMLVideoElement },
                animation: 'attack' | 'hurt' | 'idle' | 'ko' | 'victory',
                shouldLoop: boolean,
            ) => Promise<void>;
        };
        const activeVideo = document.createElement('video');
        const fighter = {
            canvas: document.createElement('canvas'),
            side: 'left' as const,
            video: document.createElement('video'),
        };
        privateApi.activeVideosBySide.left = activeVideo;
        spyOn(privateApi, 'setNamedAnimation').and.returnValue(Promise.resolve());
        let didResolve = false;

        const animationPromise = privateApi.playAnimationOnce(fighter, 'attack').then(() => {
            didResolve = true;
        });

        await Promise.resolve();
        activeVideo.dispatchEvent(new Event('ended'));
        await animationPromise;

        expect(didResolve).toBeTrue();
        expect(privateApi.setNamedAnimation).toHaveBeenCalledWith(fighter, 'attack', false);
    });

    it('should avoid clearing the preview canvas when the computed size is unchanged', () => {
        const privateApi = context.component as unknown as {
            resizePreviewCanvas: (video: HTMLVideoElement, canvas: HTMLCanvasElement) => boolean;
        };
        const video = document.createElement('video');
        const canvas = document.createElement('canvas');
        Object.defineProperty(video, 'videoWidth', { value: PREVIEW_SIDE, configurable: true });
        Object.defineProperty(video, 'videoHeight', { value: PREVIEW_SIDE, configurable: true });
        canvas.width = PREVIEW_SIDE;
        canvas.height = PREVIEW_SIDE;

        const didResize = privateApi.resizePreviewCanvas(video, canvas);

        expect(didResize).toBeFalse();
        expect(canvas.width).toBe(PREVIEW_SIDE);
        expect(canvas.height).toBe(PREVIEW_SIDE);
    });

    it('should invert zeus, hera and artemis attack facings only during attack animations', () => {
        const privateApi = context.component as unknown as {
            activeAnimationBySide: { left: 'attack' | 'idle'; right: 'attack' | 'idle' };
        };

        context.component.currentPlayer = createPlayer('Zeus');
        privateApi.activeAnimationBySide.left = 'attack';
        expect(context.component.shouldMirrorSide('left')).toBeFalse();
        privateApi.activeAnimationBySide.left = 'idle';
        expect(context.component.shouldMirrorSide('left')).toBeTrue();

        context.component.opponent = createPlayer('Hera', 'p2');
        privateApi.activeAnimationBySide.right = 'attack';
        expect(context.component.shouldMirrorSide('right')).toBeTrue();
        privateApi.activeAnimationBySide.right = 'idle';
        expect(context.component.shouldMirrorSide('right')).toBeFalse();

        context.component.currentPlayer = createPlayer('Artemis');
        privateApi.activeAnimationBySide.left = 'attack';
        expect(context.component.shouldMirrorSide('left')).toBeFalse();
        privateApi.activeAnimationBySide.left = 'idle';
        expect(context.component.shouldMirrorSide('left')).toBeTrue();
    });
});
