export function appendCacheBuster(path: string): string {
    const separator = path.includes('?') ? '&' : '?';
    return `${path}${separator}retry=${Date.now()}`;
}

export function stripUrlSearchAndHash(path: string): string {
    return path.split('#')[0].split('?')[0];
}
