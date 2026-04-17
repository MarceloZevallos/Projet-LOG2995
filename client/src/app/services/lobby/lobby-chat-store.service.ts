import { Injectable } from '@angular/core';
import { LOBBY_CHAT_STORAGE_KEY, LOBBY_LOCAL_KEY } from '@app/constants/lobby.constants';
import { ChatMessage } from './lobby-client.types';

const MAX_STORED_CHAT_MESSAGES = 250;

@Injectable({ providedIn: 'root' })
export class LobbyChatStoreService {
    private readonly messagesStore = new Map<string, ChatMessage[]>();

    constructor() {
        this.restoreMessagesStore();
    }

    appendMessage(lobbyId: string | undefined, message: ChatMessage): ChatMessage {
        const key = lobbyId || message.lobbyId || LOBBY_LOCAL_KEY;
        const storedMessages = this.messagesStore.get(key) || [];
        const normalizedMessage = { ...message, lobbyId: key };

        this.insertMessageChronologically(storedMessages, normalizedMessage);
        this.trimStoredMessages(storedMessages);
        this.messagesStore.set(key, storedMessages);
        this.persistMessagesStore();

        return normalizedMessage;
    }

    getStoredMessages(lobbyId?: string): ChatMessage[] {
        const key = lobbyId || LOBBY_LOCAL_KEY;
        return [...(this.messagesStore.get(key) || [])];
    }

    removeLobbyMessages(lobbyId: string): void {
        this.messagesStore.delete(lobbyId);
        this.persistMessagesStore();
    }

    private persistMessagesStore(): void {
        try {
            sessionStorage.setItem(LOBBY_CHAT_STORAGE_KEY, JSON.stringify(Object.fromEntries(this.messagesStore.entries())));
        } catch {
            // If storage fails (e.g., quota exceeded), we silently ignore as it's non-critical and will be retried 
            // on next message append. 
        }
    }

    private restoreMessagesStore(): void {
        try {
            const raw = sessionStorage.getItem(LOBBY_CHAT_STORAGE_KEY);
            if (!raw) return;

            const data = JSON.parse(raw) as Record<string, ChatMessage[]>;
            for (const [key, messages] of Object.entries(data)) {
                this.messagesStore.set(key, this.normalizeStoredMessages(messages || []));
            }
        } catch {
            this.messagesStore.clear();
        }
    }

    private normalizeStoredMessages(messages: ChatMessage[]): ChatMessage[] {
        const sortedMessages = [...messages].sort(
            (leftMessage, rightMessage) => this.getMessageTimestamp(leftMessage) - this.getMessageTimestamp(rightMessage),
        );
        return sortedMessages.length <= MAX_STORED_CHAT_MESSAGES
            ? sortedMessages
            : sortedMessages.slice(sortedMessages.length - MAX_STORED_CHAT_MESSAGES);
    }

    private insertMessageChronologically(storedMessages: ChatMessage[], message: ChatMessage): void {
        const incomingTimestamp = this.getMessageTimestamp(message);
        const lastMessage = storedMessages[storedMessages.length - 1];
        if (!lastMessage || incomingTimestamp >= this.getMessageTimestamp(lastMessage)) {
            storedMessages.push(message);
            return;
        }

        let insertIndex = storedMessages.length - 1;
        while (insertIndex >= 0 && this.getMessageTimestamp(storedMessages[insertIndex]) > incomingTimestamp) {
            insertIndex--;
        }
        storedMessages.splice(insertIndex + 1, 0, message);
    }

    private trimStoredMessages(storedMessages: ChatMessage[]): void {
        const overflowCount = storedMessages.length - MAX_STORED_CHAT_MESSAGES;
        if (overflowCount > 0) {
            storedMessages.splice(0, overflowCount);
        }
    }

    private getMessageTimestamp(message: ChatMessage): number {
        return new Date(message.at).getTime();
    }
}
