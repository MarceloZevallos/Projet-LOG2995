import {
    createChunkReloadStorageKey,
    installChunkLoadRecovery,
    isChunkLoadFailure,
    tryRecoverFromChunkLoadFailure,
} from './chunk-load-recovery.util';

describe('chunk-load-recovery.util', () => {
    it('createChunkReloadStorageKey should include the pathname in a stable prefix', () => {
        expect(createChunkReloadStorageKey('/main-ABC123.js')).toBe('log2995:chunk-reload:/main-ABC123.js');
    });

    it('isChunkLoadFailure should detect dynamic import fetch failures', () => {
        const error = new Error('Failed to fetch dynamically imported module: /chunk-XYZ.js');
        expect(isChunkLoadFailure(error)).toBeTrue();
    });

    it('isChunkLoadFailure should ignore unrelated errors', () => {
        expect(isChunkLoadFailure(new Error('Network timeout'))).toBeFalse();
    });

    it('tryRecoverFromChunkLoadFailure should set marker and reload once', () => {
        const dependencies = createDependencies();

        const firstAttempt = tryRecoverFromChunkLoadFailure(
            'Failed to fetch dynamically imported module: /chunk-XYZ.js',
            dependencies,
        );
        const secondAttempt = tryRecoverFromChunkLoadFailure(
            'Failed to fetch dynamically imported module: /chunk-XYZ.js',
            dependencies,
        );

        expect(firstAttempt).toBeTrue();
        expect(secondAttempt).toBeFalse();
        expect(dependencies.reload).toHaveBeenCalledTimes(1);
    });

    it('installChunkLoadRecovery should recover from window error events', () => {
        const dependencies = createDependencies();
        const listeners = createListenersRegistry();

        installChunkLoadRecovery(listeners.windowLike, dependencies);
        listeners.emitError({ message: 'Failed to fetch dynamically imported module: /chunk-AAA.js' });

        expect(dependencies.reload).toHaveBeenCalledTimes(1);
    });

    it('installChunkLoadRecovery should recover from unhandled promise rejections', () => {
        const dependencies = createDependencies();
        const listeners = createListenersRegistry();

        installChunkLoadRecovery(listeners.windowLike, dependencies);
        listeners.emitUnhandledRejection({ reason: new Error('Loading chunk 44 failed') });

        expect(dependencies.reload).toHaveBeenCalledTimes(1);
    });

    it('installChunkLoadRecovery should not reload for non-chunk failures', () => {
        const dependencies = createDependencies();
        const listeners = createListenersRegistry();

        installChunkLoadRecovery(listeners.windowLike, dependencies);
        listeners.emitUnhandledRejection({ reason: new Error('Some other application error') });

        expect(dependencies.reload).not.toHaveBeenCalled();
    });
});

function createDependencies() {
    const storageMap = new Map<string, string>();
    return {
        reload: jasmine.createSpy('reload'),
        sessionStorage: {
            getItem: (key: string) => storageMap.get(key) ?? null,
            setItem: (key: string, value: string) => {
                storageMap.set(key, value);
            },
        },
        storageKey: 'log2995:chunk-reload:/main.js',
    };
}

function createListenersRegistry() {
    let errorListener: ((event: { error?: unknown; message?: string }) => void) | undefined;
    let unhandledRejectionListener: ((event: { reason?: unknown }) => void) | undefined;

    const windowLike = {
        addEventListener(type: 'error' | 'unhandledrejection', listener: unknown) {
            if (type === 'error') {
                errorListener = listener as (event: { error?: unknown; message?: string }) => void;
                return;
            }
            unhandledRejectionListener = listener as (event: { reason?: unknown }) => void;
        },
    };

    return {
        windowLike,
        emitError: (event: { error?: unknown; message?: string }) => {
            if (!errorListener) {
                fail('error listener was not registered');
                return;
            }
            errorListener(event);
        },
        emitUnhandledRejection: (event: { reason?: unknown }) => {
            if (!unhandledRejectionListener) {
                fail('unhandledrejection listener was not registered');
                return;
            }
            unhandledRejectionListener(event);
        },
    };
}

