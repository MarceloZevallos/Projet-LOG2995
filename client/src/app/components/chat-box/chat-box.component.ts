import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatMessage } from '@app/services/lobby/lobby-client.service';

const DEFAULT_MAX_MESSAGE_LENGTH = 200;
const HASH_MULTIPLIER = 31;
const SYSTEM_SENDER_ID = 'system';
const SYSTEM_AUTHOR_COLOR = 'rgba(255,255,255,0.55)';
const AUTHOR_COLORS = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'];

@Component({
    selector: 'app-chat-box',
    templateUrl: './chat-box.component.html',
    styleUrls: ['./chat-box.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule],
})
export class ChatBoxComponent implements OnChanges {
    @Input() messages: ChatMessage[] = [];
    @Input() currentUserName = '';
    @Input() canSendMessage = false;
    @Input() maxMessageLength = DEFAULT_MAX_MESSAGE_LENGTH;

    @Output() messageSent = new EventEmitter<string>();

    @ViewChild('messagesContainer') private messagesContainer?: ElementRef<HTMLDivElement>;

    messageText = '';

    ngOnChanges(changes: SimpleChanges): void {
        if (changes.messages) {
            setTimeout(() => this.scrollMessagesToBottom());
        }
    }

    submitMessage(): void {
        const text = this.messageText.trim();
        if (!this.canSendMessage || !text || text.length > this.maxMessageLength) return;
        this.messageSent.emit(text);
        this.messageText = '';
    }

    formatTime(at?: string): string {
        if (!at) return '';
        const date = new Date(at);
        if (Number.isNaN(date.getTime())) return '';
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        return `${hours}:${minutes}:${seconds}`;
    }

    getAuthorColor(message: ChatMessage): string {
        if (message.userId === SYSTEM_SENDER_ID) return SYSTEM_AUTHOR_COLOR;

        const normalizedName = message.name?.trim().toLowerCase();
        const colorKey = normalizedName && normalizedName.length > 0 ? normalizedName : message.userId;
        let hash = 0;
        for (const char of colorKey) {
            hash = (hash * HASH_MULTIPLIER + char.charCodeAt(0)) % AUTHOR_COLORS.length;
        }
        return AUTHOR_COLORS[hash];
    }

    private scrollMessagesToBottom(): void {
        const container = this.messagesContainer?.nativeElement;
        if (!container) return;
        container.scrollTop = container.scrollHeight;
    }
}
