import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DEFAULT_MAX_MESSAGE_LENGTH } from '@app/constants/chat.constants';
import { ChatMessage } from '@app/services/lobby/lobby-client.types';
import { formatChatMessageTime, getChatAuthorColor } from '@app/utils/chat-message.utils';

@Component({
    selector: 'app-chat-box',
    templateUrl: './chat-box.component.html',
    styleUrls: ['./chat-box.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule],
})
export class ChatBoxComponent implements OnChanges {
    @Input() messages: ChatMessage[] = [];
    @Input() journalMessages: ChatMessage[] = [];
    @Input() currentUserName = '';
    @Input() canSendMessage = false;
    @Input() maxMessageLength = DEFAULT_MAX_MESSAGE_LENGTH;
    @Input() showJournal = false;

    @Output() messageSent = new EventEmitter<string>();

    @ViewChild('messagesContainer') private messagesContainer?: ElementRef<HTMLDivElement>;
    @ViewChild('journalContainer') private journalContainer?: ElementRef<HTMLDivElement>;

    messageText = '';
    activeTab: 'chat' | 'journal' = 'chat';

    ngOnChanges(changes: SimpleChanges): void {
        if (changes.messages) {
            setTimeout(() => this.scrollMessagesToBottom());
        }
        if (changes.journalMessages) {
            setTimeout(() => this.scrollJournalToBottom());
        }
    }

    switchTab(tab: 'chat' | 'journal'): void {
        this.activeTab = tab;
        if (tab === 'journal') {
            setTimeout(() => this.scrollJournalToBottom());
        } else {
            setTimeout(() => this.scrollMessagesToBottom());
        }
    }

    submitMessage(): void {
        const text = this.messageText.trim();
        if (!this.canSendMessage || !text || text.length > this.maxMessageLength) return;
        this.messageSent.emit(text);
        this.messageText = '';
    }

    handleEnterShortcut(event: Event): void {
        const keyboardEvent = event instanceof KeyboardEvent ? event : null;
        if (keyboardEvent?.shiftKey || keyboardEvent?.isComposing) return;
        event.preventDefault();
        this.submitMessage();
    }

    formatTime(at?: string): string {
        return formatChatMessageTime(at);
    }

    getAuthorColor(message: ChatMessage): string {
        return getChatAuthorColor(message);
    }

    private scrollMessagesToBottom(): void {
        const container = this.messagesContainer?.nativeElement;
        if (!container) return;
        container.scrollTop = container.scrollHeight;
    }

    private scrollJournalToBottom(): void {
        const container = this.journalContainer?.nativeElement;
        if (!container) return;
        container.scrollTop = container.scrollHeight;
    }
}
