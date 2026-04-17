import { AUTHOR_COLORS, SYSTEM_AUTHOR_COLOR, SYSTEM_SENDER_ID } from '@app/constants/chat.constants';
import { ChatMessage } from '@app/services/lobby/lobby-client.types';
import { formatChatMessageTime, getChatAuthorColor, isSystemChatMessage } from './chat-message.utils';

describe('chat-message.utils', () => {
    it('formatChatMessageTime should return an empty string for invalid values', () => {
        expect(formatChatMessageTime()).toBe('');
        expect(formatChatMessageTime('invalid-date')).toBe('');
    });

    it('formatChatMessageTime should format a valid local timestamp as HH:mm:ss', () => {
        const formatted = formatChatMessageTime('2026-01-01T09:05:07');
        expect(formatted).toBe('09:05:07');
    });

    it('getChatAuthorColor should return system color for system sender', () => {
        const message: ChatMessage = {
            at: '2026-01-01T09:05:07',
            message: 'System message',
            name: 'System',
            userId: SYSTEM_SENDER_ID,
        };

        expect(getChatAuthorColor(message)).toBe(SYSTEM_AUTHOR_COLOR);
    });

    it('isSystemChatMessage should detect localized system sender names', () => {
        const message: ChatMessage = {
            at: '2026-01-01T09:05:07',
            message: 'Message systeme',
            name: 'Système',
            userId: 'legacy-1',
        };

        expect(isSystemChatMessage(message)).toBeTrue();
        expect(getChatAuthorColor(message)).toBe(SYSTEM_AUTHOR_COLOR);
    });

    it('getChatAuthorColor should produce deterministic colors based on normalized author name', () => {
        const left: ChatMessage = {
            at: '2026-01-01T09:05:07',
            message: 'Hello',
            name: '  Athena  ',
            userId: 'u-1',
        };
        const right: ChatMessage = {
            at: '2026-01-01T09:05:08',
            message: 'Hello again',
            name: 'athena',
            userId: 'u-2',
        };

        const leftColor = getChatAuthorColor(left);
        const rightColor = getChatAuthorColor(right);

        expect(leftColor).toBe(rightColor);
        expect(AUTHOR_COLORS).toContain(leftColor);
    });

    it('getChatAuthorColor should fallback to user id when name is empty', () => {
        const message: ChatMessage = {
            at: '2026-01-01T09:05:07',
            message: 'No visible name',
            name: '   ',
            userId: 'u-fallback',
        };

        expect(AUTHOR_COLORS).toContain(getChatAuthorColor(message));
    });
});
