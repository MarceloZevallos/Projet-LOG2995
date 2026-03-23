import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { NotificationService } from '@app/services/utils/notification.service';

@Component({
    selector: 'app-toast',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './toast.component.html',
    styleUrls: ['./toast.component.scss'],
})
export class ToastComponent {
    private readonly notificationService = inject(NotificationService);

    get notifications() {
        return this.notificationService.notifications();
    }

    remove(id: number): void {
        this.notificationService.remove(id);
    }
}
