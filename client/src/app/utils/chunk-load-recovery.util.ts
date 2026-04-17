export interface ChunkLoadRecoveryDependencies {
    reload: () => void;
    sessionStorage: Pick<Storage, 'getItem' | 'setItem'>;
    storageKey: string;
}

export interface ChunkLoadRecoveryWindow {
    addEventListener(type: 'error', listener: (event: { error?: unknown; message?: string }) => void): void;
    addEventListener(type: 'unhandledrejection', listener: (event: { reason?: unknown }) => void): void;
}

const DYNAMIC_IMPORT_FETCH_ERROR = 'Failed to fetch dynamically imported module';
const LEGACY_CHUNK_LOAD_ERROR = 'Loading chunk';
const CHUNK_LOAD_ERROR_NAME = 'ChunkLoadError';
const RECOVERY_MARKER_VALUE = '1';

export function createChunkReloadStorageKey(pathname: string): string {
    return `log2995:chunk-reload:${pathname}`;
}

export function isChunkLoadFailure(error: unknown): boolean {
    const message = extractErrorMessage(error);
    return message.includes(DYNAMIC_IMPORT_FETCH_ERROR)
        || message.includes(LEGACY_CHUNK_LOAD_ERROR)
        || message.includes(CHUNK_LOAD_ERROR_NAME);
}

export function tryRecoverFromChunkLoadFailure(error: unknown, dependencies: ChunkLoadRecoveryDependencies): boolean {
    if (!isChunkLoadFailure(error)) {
        return false;
    }
    if (dependencies.sessionStorage.getItem(dependencies.storageKey)) {
        return false;
    }

    dependencies.sessionStorage.setItem(dependencies.storageKey, RECOVERY_MARKER_VALUE);
    dependencies.reload();
    return true;
}

export function installChunkLoadRecovery(
    windowLike: ChunkLoadRecoveryWindow,
    dependencies: ChunkLoadRecoveryDependencies,
): void {
    windowLike.addEventListener('error', (event) => {
        tryRecoverFromChunkLoadFailure(event.error ?? event.message, dependencies);
    });

    windowLike.addEventListener('unhandledrejection', (event) => {
        tryRecoverFromChunkLoadFailure(event.reason, dependencies);
    });
}

function extractErrorMessage(error: unknown): string {
    if (typeof error === 'string') {
        return error;
    }
    if (error instanceof Error) {
        return error.message;
    }
    return '';
}

