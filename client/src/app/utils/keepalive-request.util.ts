const CONTENT_TYPE_HEADER_NAME = 'Content-Type';
const JSON_CONTENT_TYPE = 'application/json';

export function dispatchKeepaliveJsonRequest(url: string, payload: object): boolean {
    const body = JSON.stringify(payload);

    if (typeof navigator.sendBeacon === 'function') {
        const requestBlob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon(url, requestBlob)) {
            return true;
        }
    }

    if (typeof window.fetch === 'function') {
        void window.fetch(url, {
            method: 'POST',
            headers: {
                [CONTENT_TYPE_HEADER_NAME]: JSON_CONTENT_TYPE,
            },
            body,
            keepalive: true,
        }).catch(() => undefined);
        return true;
    }

    return false;
}
