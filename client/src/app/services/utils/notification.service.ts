import { Injectable, signal } from '@angular/core';

interface Notification {
    id: number;
    message: string;
    type: string;
}

@Injectable({
    providedIn: 'root',
})
export class NotificationService {
    private idCounter = 0;
    private readonly defaultDuration = 2000;
    private readonly timeoutById = new Map<number, ReturnType<typeof setTimeout>>();

    notifications = signal<Notification[]>([]);

    showError(message: string, duration: number = this.defaultDuration): void {
        this.addNotification(message, 'error', duration);
    }

    showSuccess(message: string, duration: number = this.defaultDuration): void {
        this.addNotification(message, 'success', duration);
    }

    showInfo(message: string, duration: number = this.defaultDuration): void {
        this.addNotification(message, 'info', duration);
    }

    remove(id: number): void {
        const timeout = this.timeoutById.get(id);
        if (timeout) {
            clearTimeout(timeout);
            this.timeoutById.delete(id);
        }

        this.notifications.update((notifications) => notifications.filter((n) => n.id !== id));
    }

    private addNotification(message: string, type: string, duration: number): void {
        const existingNotification = this.notifications().find((notification) => notification.type === type && notification.message === message);
        if (existingNotification) {
            this.scheduleAutoRemove(existingNotification.id, duration);
            return;
        }

        const id = this.idCounter++;
        const newNotification: Notification = { id, message, type };

        this.notifications.update((notifications) => [...notifications, newNotification]);
        this.scheduleAutoRemove(id, duration);
    }

    private scheduleAutoRemove(id: number, duration: number): void {
        const existingTimeout = this.timeoutById.get(id);
        if (existingTimeout) {
            clearTimeout(existingTimeout);
            this.timeoutById.delete(id);
        }

        if (duration > 0) {
            const timeout = setTimeout(() => this.remove(id), duration);
            this.timeoutById.set(id, timeout);
        }
    }
}
