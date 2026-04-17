const HEX_RADIX = 16;
const RANDOM_SLICE_START = 2;
const RANDOM_SLICE_END = 10;

export function generateUserId(prefix = 'user'): string {
    const cryptoApi = globalThis.crypto;
    if (cryptoApi?.randomUUID) {
        return cryptoApi.randomUUID();
    }

    const timestampPart = Date.now().toString(HEX_RADIX);
    const randomPart = Math.random().toString(HEX_RADIX).slice(RANDOM_SLICE_START, RANDOM_SLICE_END);
    return `${prefix}-${timestampPart}-${randomPart}`;
}
