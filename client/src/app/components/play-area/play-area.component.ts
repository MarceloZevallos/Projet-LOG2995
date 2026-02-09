import { Component, computed, effect, HostListener, inject, signal } from '@angular/core';
import { MAX_TIME } from '@app/constants/consts';
import { MouseService } from '@app/services/mouse.service';
import { TimeService } from '@app/services/time.service';

@Component({
    selector: 'app-play-area',
    templateUrl: './play-area.component.html',
    styleUrls: ['./play-area.component.scss'],
})
export class PlayAreaComponent {
    buttonPressed = '';
    formattedTime = computed(() => {
        const time = this.timeService.time();
        const minutes = Math.floor(time / MAX_TIME)
            .toString()
            .padStart(2, '0');
        const seconds = (time % MAX_TIME).toString().padStart(2, '0');
        return `${minutes}:${seconds}`;
    });
    timerExpired = signal(false);

    private readonly timer = 5;

    // Injection de dependance hors du constructeur
    // Equivalent a constructor(priate readonly timeService: TimeService)
    private readonly timeService: TimeService = inject(TimeService);
    private readonly mouseService: MouseService = inject(MouseService);

    constructor() {
        effect(() => {
            this.timerExpired.set(this.timeService.time() <= 2 && this.timeService.time() > 0);
        });
    }

    @HostListener('keydown', ['$event'])
    buttonDetect(event: KeyboardEvent) {
        this.buttonPressed = event.key;
    }

    mouseHitDetect(event: MouseEvent) {
        if (this.mouseService.isLeftClick(event)) {
            this.timeService.startTimer(this.timer);
        }
    }
}
