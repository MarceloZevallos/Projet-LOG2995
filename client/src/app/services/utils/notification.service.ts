import { Injectable, signal } from '@angular/core';

export interface Notification {
    id: number;
    message: string;
    type: string;
}

@Injectable({
    providedIn: 'root',
})
export class NotificationService {
    private idCounter = 0;
    private readonly defaultDuration = 5000;

    notifications = signal<Notification[]>([]);

    showError(message: string, duration: number = this.defaultDuration): void {
        this.addNotification(message, 'error', duration);
    }

    showSuccess(message: string, duration: number = this.defaultDuration): void {
        this.addNotification(message, 'success', duration);
    }

    remove(id: number): void {
        this.notifications.update((notifications) => notifications.filter((n) => n.id !== id));
    }

    private addNotification(message: string, type: string, duration: number): void {
        const id = this.idCounter++;
        const newNotification: Notification = { id, message, type };

        this.notifications.update((notifications) => [...notifications, newNotification]);

        if (duration > 0) {
            setTimeout(() => this.remove(id), duration);
        }
    }
}
