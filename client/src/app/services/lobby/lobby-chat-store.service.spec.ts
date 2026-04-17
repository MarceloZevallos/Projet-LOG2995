import { LOBBY_CHAT_STORAGE_KEY, LOBBY_LOCAL_KEY } from '@app/constants/lobby.constants';
import { ChatMessage } from './lobby-client.types';
import { LobbyChatStoreService } from './lobby-chat-store.service';

describe('LobbyChatStoreService', () => {
    beforeEach(() => {
        sessionStorage.clear();
    });

    it('appendMessage should store messages by explicit lobby id and normalize message lobbyId', () => {
        const service = new LobbyChatStoreService();
        const appended = service.appendMessage(
            'lobby-1',
            createMessage({
                at: '2026-01-01T10:00:00',
                lobbyId: undefined,
                message: 'Hello',
                name: 'Alice',
                userId: 'u-1',
            }),
        );

        expect(appended.lobbyId).toBe('lobby-1');
        expect(service.getStoredMessages('lobby-1').length).toBe(1);
        expect(service.getStoredMessages('lobby-1')[0].message).toBe('Hello');
    });

    it('appendMessage should use local key when no lobby id is provided', () => {
        const service = new LobbyChatStoreService();
        service.appendMessage(
            undefined,
            createMessage({
                at: '2026-01-01T10:00:00',
                message: 'Local',
                name: 'System',
                userId: 'system',
            }),
        );

        const localMessages = service.getStoredMessages();
        expect(localMessages.length).toBe(1);
        expect(localMessages[0].lobbyId).toBe(LOBBY_LOCAL_KEY);
    });

    it('appendMessage should insert out-of-order messages chronologically', () => {
        const service = new LobbyChatStoreService();
        service.appendMessage('lobby-1', createMessage({ at: '2026-01-01T10:00:03', message: 'Third', name: 'A', userId: '1' }));
        service.appendMessage('lobby-1', createMessage({ at: '2026-01-01T10:00:01', message: 'First', name: 'A', userId: '1' }));
        service.appendMessage('lobby-1', createMessage({ at: '2026-01-01T10:00:02', message: 'Second', name: 'A', userId: '1' }));

        const storedMessages = service.getStoredMessages('lobby-1');
        expect(storedMessages.map((message) => message.message)).toEqual(['First', 'Second', 'Third']);
    });

    it('appendMessage should trim storage to 250 messages per lobby', () => {
        const service = new LobbyChatStoreService();
        const insertedMessageCount = Number('260');
        const maxStoredMessages = Number('250');
        const baseTimestamp = Date.parse('2026-01-01T10:00:00Z');
        const millisecondsPerSecond = Number('1000');
        for (let messageIndex = 0; messageIndex < insertedMessageCount; messageIndex++) {
            const date = new Date(baseTimestamp + messageIndex * millisecondsPerSecond);
            service.appendMessage(
                'lobby-1',
                createMessage({
                    at: date.toISOString(),
                    message: `msg-${messageIndex}`,
                    name: 'Alice',
                    userId: 'u-1',
                }),
            );
        }

        const storedMessages = service.getStoredMessages('lobby-1');
        expect(storedMessages.length).toBe(maxStoredMessages);
        expect(storedMessages[0].message).toBe('msg-10');
        expect(storedMessages[249].message).toBe('msg-259');
    });

    it('constructor should restore, sort and trim persisted messages', () => {
        const lobbyOneId = 'lobby-1';
        const persisted: Record<string, ChatMessage[]> = {};
        persisted[lobbyOneId] = [
            createMessage({ at: '2026-01-01T10:00:03', message: 'c', name: 'A', userId: '1', lobbyId: lobbyOneId }),
            createMessage({ at: '2026-01-01T10:00:01', message: 'a', name: 'A', userId: '1', lobbyId: lobbyOneId }),
            createMessage({ at: '2026-01-01T10:00:02', message: 'b', name: 'A', userId: '1', lobbyId: lobbyOneId }),
        ];
        sessionStorage.setItem(LOBBY_CHAT_STORAGE_KEY, JSON.stringify(persisted));

        const service = new LobbyChatStoreService();
        const storedMessages = service.getStoredMessages(lobbyOneId);

        expect(storedMessages.map((message) => message.message)).toEqual(['a', 'b', 'c']);
    });

    it('removeLobbyMessages should delete lobby messages and persist deletion', () => {
        const service = new LobbyChatStoreService();
        service.appendMessage('lobby-1', createMessage({ at: '2026-01-01T10:00:01', message: 'a', name: 'A', userId: '1' }));
        service.appendMessage('lobby-2', createMessage({ at: '2026-01-01T10:00:02', message: 'b', name: 'B', userId: '2' }));

        service.removeLobbyMessages('lobby-1');

        expect(service.getStoredMessages('lobby-1')).toEqual([]);
        expect(service.getStoredMessages('lobby-2').length).toBe(1);
        const persistedRaw = sessionStorage.getItem(LOBBY_CHAT_STORAGE_KEY);
        expect(persistedRaw).toContain('lobby-2');
        expect(persistedRaw).not.toContain('lobby-1');
    });
});

function createMessage(
    overrides: Partial<ChatMessage> & Pick<ChatMessage, 'at' | 'message' | 'name' | 'userId'>,
): ChatMessage {
    return {
        at: overrides.at,
        lobbyId: overrides.lobbyId,
        message: overrides.message,
        name: overrides.name,
        userId: overrides.userId,
    };
}
