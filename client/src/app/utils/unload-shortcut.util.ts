export function isUnloadShortcut(event: KeyboardEvent, includeCloseShortcut = false): boolean {
    const normalizedKey = event.key.toLowerCase();
    return isReloadKey(normalizedKey)
        || (isModifierPressed(event) && isBrowserShortcutKey(normalizedKey, includeCloseShortcut));
}

function isReloadKey(key: string): boolean {
    return key === 'f5';
}

function isModifierPressed(event: KeyboardEvent): boolean {
    return event.ctrlKey || event.metaKey;
}

function isBrowserShortcutKey(key: string, includeCloseShortcut: boolean): boolean {
    if (key === 'r') {
        return true;
    }

    return includeCloseShortcut && key === 'w';
}
