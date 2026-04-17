import {
    AUTHOR_COLORS,
    HASH_MULTIPLIER,
    SYSTEM_AUTHOR_COLOR,
    SYSTEM_SENDER_ID,
} from '@app/constants/chat.constants';
import { ChatMessage } from '@app/services/lobby/lobby-client.types';

const SYSTEM_LABELS = new Set(['system', 'systeme']);

function normalizeSystemLabel(value: string | undefined): string {
    return (value ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

export function isSystemChatMessage(message: ChatMessage): boolean {
    if (normalizeSystemLabel(message.userId) === SYSTEM_SENDER_ID) {
        return true;
    }

    return SYSTEM_LABELS.has(normalizeSystemLabel(message.name));
}

export function formatChatMessageTime(at?: string): string {
    if (!at) return '';
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return '';
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
}

export function getChatAuthorColor(message: ChatMessage): string {
    if (isSystemChatMessage(message)) return SYSTEM_AUTHOR_COLOR;

    const normalizedName = message.name?.trim().toLowerCase();
    const colorKey = normalizedName && normalizedName.length > 0 ? normalizedName : message.userId;
    let hash = 0;
    for (const char of colorKey) {
        hash = (hash * HASH_MULTIPLIER + char.charCodeAt(0)) % AUTHOR_COLORS.length;
    }
    return AUTHOR_COLORS[hash];
}
