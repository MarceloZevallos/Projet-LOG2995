import { Board } from '@app/interfaces/board';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { CharacterAnimationManagerService } from '@app/services/animation/character-animation-manager.service';
import { PartyPlayer, PartySnapshot } from '@common/party';

const ASSET_PRELOAD_TIMEOUT_MS = 10000;

export function collectRenderableAssetPaths(
    board: Board,
    snapshot: PartySnapshot,
    player: PartyPlayer | undefined,
    characterAnimationManager: CharacterAnimationManagerService,
): string[] {
    const assetPaths = new Set(collectBoardAssetPaths(board));

    for (const snapshotPlayer of snapshot.players) {
        addAssetPath(assetPaths, snapshotPlayer.attributes.avatar);
        for (const animationPath of characterAnimationManager.getAnimationPathsForPlayer(snapshotPlayer)) {
            addAssetPath(assetPaths, animationPath);
        }
    }

    addAssetPath(assetPaths, player?.attributes.avatar);
    for (const animationPath of characterAnimationManager.getAnimationPathsForPlayer(player)) {
        addAssetPath(assetPaths, animationPath);
    }

    return [...assetPaths];
}

export function collectBoardAssetPaths(board: Board): string[] {
    const assetPaths = new Set<string>();
    for (const column of board.grid.cells) {
        for (const cell of column) {
            addAssetPath(assetPaths, cell.path);
            addAssetPath(assetPaths, cell.objectPath);
        }
    }
    return [...assetPaths];
}

export async function preloadAssetPaths(
    assetPaths: string[],
    animationPreloadService: AnimationPreloadService,
    preloadCache: Map<string, Promise<void>>,
): Promise<void> {
    await Promise.all(assetPaths.map((assetPath) => preloadAsset(assetPath, animationPreloadService, preloadCache)));
}

export function splitInitialCriticalAssetPaths(assetPaths: string[]): { critical: string[]; deferred: string[] } {
    const critical: string[] = [];
    const deferred: string[] = [];

    for (const assetPath of assetPaths) {
        if (isVideoAsset(assetPath)) {
            deferred.push(assetPath);
            continue;
        }
        critical.push(assetPath);
    }

    return { critical, deferred };
}

export async function waitForNextFrame(): Promise<void> {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

function addAssetPath(assetPaths: Set<string>, path: string | null | undefined): void {
    const normalizedPath = path?.trim();
    if (!normalizedPath || !normalizedPath.includes('assets/')) return;
    assetPaths.add(normalizedPath);
}

function preloadAsset(
    assetPath: string,
    animationPreloadService: AnimationPreloadService,
    preloadCache: Map<string, Promise<void>>,
): Promise<void> {
    const existingPromise = preloadCache.get(assetPath);
    if (existingPromise) return existingPromise;

    const preloadPromise = isVideoAsset(assetPath)
        ? animationPreloadService.preloadAnimationAsset(assetPath)
        : preloadImageAsset(assetPath);

    preloadCache.set(assetPath, preloadPromise);
    return preloadPromise;
}

function preloadImageAsset(assetPath: string): Promise<void> {
    return new Promise<void>((resolve) => {
        const image = new Image();
        let settled = false;

        const finish = () => {
            if (settled) return;
            settled = true;
            image.onload = null;
            image.onerror = null;
            resolve();
        };

        const timeoutId = setTimeout(() => {
            clearTimeout(timeoutId);
            finish();
        }, ASSET_PRELOAD_TIMEOUT_MS);

        image.onload = () => {
            clearTimeout(timeoutId);
            finish();
        };
        image.onerror = () => {
            clearTimeout(timeoutId);
            finish();
        };
        image.src = assetPath;

        if (image.complete) {
            clearTimeout(timeoutId);
            finish();
        }
    });
}

function isVideoAsset(assetPath: string): boolean {
    return assetPath.toLowerCase().endsWith('.webm');
}
