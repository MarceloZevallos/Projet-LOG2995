import { AfterViewChecked, Component, ElementRef, OnDestroy, QueryList, ViewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';

interface AnimationPreview {
    label: string;
    path: string;
}

const DEFAULT_PREVIEW_WIDTH = 320;
const DEFAULT_PREVIEW_HEIGHT = 180;
const MAX_PREVIEW_SIZE = 360;
const RGBA_CHANNEL_COUNT = 4;
const ALPHA_CHANNEL_OFFSET = 3;
const GREEN_SCREEN_THRESHOLD = 80;
const GREEN_SCREEN_ADVANTAGE = 35;
const GREEN_EDGE_THRESHOLD = 70;
const GREEN_EDGE_ADVANTAGE = 15;
const GREEN_RED_RATIO = 1.2;
const GREEN_BLUE_RATIO = 1.15;
const GREEN_EDGE_ALPHA_MULTIPLIER = 3;

@Component({
    selector: 'app-main-page',
    templateUrl: './main-page.component.html',
    styleUrls: ['./main-page.component.scss'],
    imports: [RouterLink],
})
export class MainPageComponent implements AfterViewChecked, OnDestroy {
    @ViewChildren('previewCanvas') private previewCanvases!: QueryList<ElementRef<HTMLCanvasElement>>;
    @ViewChildren('previewVideo') private previewVideos!: QueryList<ElementRef<HTMLVideoElement>>;

    readonly title: string = 'Glory of the Mystics';
    readonly routeLinks = APP_ROUTE_LINKS;
    readonly animationPreviews: AnimationPreview[] = [
        { label: 'Attack', path: 'assets/animations/ares/Attack.webm' },
        { label: 'Hurt', path: 'assets/animations/ares/Hurt.webm' },
        { label: 'Idle', path: 'assets/animations/ares/Idle.webm' },
        { label: 'KOed', path: 'assets/animations/ares/KOed.webm' },
        { label: 'Victory', path: 'assets/animations/ares/victory.webm' },
    ];

    isAnimationPopupOpen = false;

    private hasInitializedAnimationPopup = false;
    private readonly animationFrameIds = new Map<string, number>();

    openAnimationPopup(): void {
        this.isAnimationPopupOpen = true;
        this.hasInitializedAnimationPopup = false;
    }

    closeAnimationPopup(): void {
        this.isAnimationPopupOpen = false;
        this.stopAnimationPreviews();
    }

    ngAfterViewChecked(): void {
        if (!this.isAnimationPopupOpen || this.hasInitializedAnimationPopup) return;
        if (!this.previewVideos.length || !this.previewCanvases.length) return;

        this.hasInitializedAnimationPopup = true;
        this.startAnimationPreviews();
    }

    ngOnDestroy(): void {
        this.stopAnimationPreviews();
    }

    private startAnimationPreviews(): void {
        const videos = this.previewVideos.toArray().map((entry) => entry.nativeElement);
        const canvases = this.previewCanvases.toArray().map((entry) => entry.nativeElement);

        videos.forEach((video, index) => {
            const canvas = canvases[index];
            const animation = this.animationPreviews[index];
            if (!canvas || !animation) return;

            const startPreview = () => {
                video.defaultMuted = true;
                video.muted = true;
                video.volume = 0;
                this.resizePreviewCanvas(video, canvas);
                void video.play().catch(() => undefined);
                this.renderAnimationFrame(animation.path, video, canvas);
            };

            if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
                startPreview();
                return;
            }

            video.addEventListener('loadeddata', startPreview, { once: true });
        });
    }

    private stopAnimationPreviews(): void {
        for (const frameId of this.animationFrameIds.values()) {
            cancelAnimationFrame(frameId);
        }
        this.animationFrameIds.clear();

        if (!this.previewVideos) return;
        for (const video of this.previewVideos.toArray().map((entry) => entry.nativeElement)) {
            video.defaultMuted = true;
            video.muted = true;
            video.volume = 0;
            video.pause();
            video.currentTime = 0;
        }
    }

    private resizePreviewCanvas(video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
        const sourceWidth = Math.max(1, video.videoWidth || DEFAULT_PREVIEW_WIDTH);
        const sourceHeight = Math.max(1, video.videoHeight || DEFAULT_PREVIEW_HEIGHT);
        const scale = Math.min(1, MAX_PREVIEW_SIZE / Math.max(sourceWidth, sourceHeight));

        canvas.width = Math.max(1, Math.round(sourceWidth * scale));
        canvas.height = Math.max(1, Math.round(sourceHeight * scale));
    }

    private renderAnimationFrame(animationKey: string, video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
        if (!this.isAnimationPopupOpen) return;

        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return;

        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            this.removeGreenScreen(context, canvas);
        }

        const frameId = requestAnimationFrame(() => this.renderAnimationFrame(animationKey, video, canvas));
        this.animationFrameIds.set(animationKey, frameId);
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
