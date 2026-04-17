import { Injectable, inject } from '@angular/core';
import { CharacterAnimationManagerService } from '@app/services/animation/character-animation-manager.service';
import { appendCacheBuster, stripUrlSearchAndHash } from '@app/utils/asset-url.util';

const VIDEO_PRELOAD_TIMEOUT_MS = 4000;
const MAX_CONCURRENT_VIDEO_PRELOADS = 2;

@Injectable({
    providedIn: 'root',
})
export class AnimationPreloadService {
    private readonly characterAnimationManager = inject(CharacterAnimationManagerService);
    private readonly preloadPromises = new Map<string, Promise<void>>();
    private readonly availableVideosByPath = new Map<string, HTMLVideoElement[]>();

    preloadAvatarAnimations(avatarPath?: string | null): Promise<void> {
        return this.preloadAnimationAssets(this.characterAnimationManager.getAnimationPathsForAvatar(avatarPath));
    }

    preloadAvatarAnimationsForAvatars(avatarPaths: (string | null | undefined)[]): Promise<void> {
        const animationPaths = avatarPaths.flatMap((avatarPath) => this.characterAnimationManager.getAnimationPathsForAvatar(avatarPath));
        return this.preloadAnimationAssets(animationPaths);
    }

    preloadAnimationAsset(path: string): Promise<void> {
        return this.preloadAnimationAssets([path]);
    }

    preloadAnimationAssets(paths: string[]): Promise<void> {
        const uniquePaths = [...new Set(paths.map((path) => this.normalizePath(path)).filter((path) => path.length > 0))];
        return this.preloadWithConcurrencyLimit(uniquePaths).then(() => undefined);
    }

    async acquireAnimationVideo(path: string): Promise<HTMLVideoElement | null> {
        const normalizedPath = this.normalizePath(path);
        if (!normalizedPath) {
            return null;
        }

        const pooledVideo = this.takeAvailableVideo(normalizedPath);
        if (pooledVideo) {
            return pooledVideo;
        }

        const existingPromise = this.preloadPromises.get(normalizedPath);
        if (existingPromise) {
            await existingPromise;
            return this.primeAnimationVideo(normalizedPath);
        }

        return this.primeAnimationVideo(normalizedPath);
    }

    releaseAnimationVideo(path: string, video: HTMLVideoElement): void {
        const normalizedPath = this.normalizePath(path);
        if (!normalizedPath) {
            this.disposeVideo(video);
            return;
        }

        this.resetVideo(video);
        this.storeAvailableVideo(normalizedPath, video);
    }

    private ensurePooledVideo(path: string): Promise<void> {
        if (this.hasAvailableVideo(path)) {
            return Promise.resolve();
        }

        const existingPromise = this.preloadPromises.get(path);
        if (existingPromise) {
            return existingPromise;
        }

        const preloadPromise = new Promise<void>((resolve) => {
            const video = document.createElement('video');
            let settled = false;

            const finish = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timeoutId);
                video.onloadeddata = null;
                video.onerror = null;
                video.removeAttribute('src');
                video.load();
                resolve();
            };

            const timeoutId = setTimeout(finish, VIDEO_PRELOAD_TIMEOUT_MS);

            video.preload = 'auto';
            video.defaultMuted = true;
            video.muted = true;
            video.volume = 0;
            video.playsInline = true;
            video.onloadeddata = finish;
            video.onerror = finish;
            video.src = path;
            video.load();

            if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
                finish();
            }
        });

        this.preloadPromises.set(path, preloadPromise);
        return preloadPromise;
    }

    private async preloadWithConcurrencyLimit(paths: string[]): Promise<void> {
        if (!paths.length) {
            return;
        }

        const queue = [...paths];
        const workerCount = Math.min(MAX_CONCURRENT_VIDEO_PRELOADS, queue.length);
        await Promise.all(Array.from({ length: workerCount }, () => this.runPreloadWorker(queue)));
    }

    private async runPreloadWorker(queue: string[]): Promise<void> {
        while (queue.length > 0) {
            const nextPath = queue.shift();
            if (!nextPath) {
                return;
            }

            await this.ensurePooledVideo(nextPath);
        }
    }

    private async primeAnimationVideo(path: string): Promise<HTMLVideoElement | null> {
        const video = document.createElement('video');
        this.configureVideo(video);
        const didLoad = await this.loadVideo(video, path);
        if (didLoad) {
            this.resetVideo(video);
            return video;
        }

        this.disposeVideo(video);
        return null;
    }

    private async loadVideo(video: HTMLVideoElement, path: string): Promise<boolean> {
        const didLoad = await this.tryLoadVideo(video, path);
        if (didLoad) {
            return true;
        }

        return this.tryLoadVideo(video, appendCacheBuster(path));
    }

    private async tryLoadVideo(video: HTMLVideoElement, path: string): Promise<boolean> {
        this.configureVideo(video);
        video.pause();
        video.currentTime = 0;
        video.src = path;
        video.load();

        const isReady = await this.waitForVideoReady(video);
        if (!isReady) {
            return false;
        }

        try {
            await video.play();
        } catch {
            return true;
        } finally {
            video.pause();
            video.currentTime = 0;
        }

        return true;
    }

    private configureVideo(video: HTMLVideoElement): void {
        video.preload = 'auto';
        video.defaultMuted = true;
        video.muted = true;
        video.volume = 0;
        video.playsInline = true;
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
    }

    private resetVideo(video: HTMLVideoElement): void {
        this.configureVideo(video);
        video.pause();
        video.currentTime = 0;
        video.loop = false;
    }

    private disposeVideo(video: HTMLVideoElement): void {
        video.pause();
        video.removeAttribute('src');
        video.load();
    }

    private async waitForVideoReady(video: HTMLVideoElement): Promise<boolean> {
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            return true;
        }

        return new Promise<boolean>((resolve) => {
            const timeoutId = window.setTimeout(() => {
                video.removeEventListener('loadeddata', onReady);
                video.removeEventListener('error', onError);
                resolve(video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
            }, VIDEO_PRELOAD_TIMEOUT_MS);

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

    private normalizePath(path: string | null | undefined): string {
        return stripUrlSearchAndHash(path?.trim() ?? '');
    }

    private hasAvailableVideo(path: string): boolean {
        return (this.availableVideosByPath.get(path)?.length ?? 0) > 0;
    }

    private takeAvailableVideo(path: string): HTMLVideoElement | null {
        const availableVideos = this.availableVideosByPath.get(path);
        if (!availableVideos?.length) {
            return null;
        }

        const video = availableVideos.pop() ?? null;
        if (availableVideos.length === 0) {
            this.availableVideosByPath.delete(path);
        }
        return video;
    }

    private storeAvailableVideo(path: string, video: HTMLVideoElement): void {
        const availableVideos = this.availableVideosByPath.get(path) ?? [];
        availableVideos.push(video);
        this.availableVideosByPath.set(path, availableVideos);
    }
}
