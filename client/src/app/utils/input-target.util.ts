export function isTypingTarget(target: EventTarget | null): boolean {
    return isEditableElement(target instanceof Element ? target : null)
        || isEditableElement(document.activeElement instanceof Element ? document.activeElement : null);
}

function isEditableElement(element: Element | null): boolean {
    if (!element) return false;
    if (element instanceof HTMLElement && element.isContentEditable) return true;
    return !!element.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
}
