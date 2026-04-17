import { Injectable, signal } from '@angular/core';
import { TIMER_TICK_MS } from '@app/constants/time.constants';

@Injectable({
    providedIn: 'root',
})
export class TimeService {
    private interval: ReturnType<typeof setInterval> | undefined;

    private readonly counter = signal(0);
    readonly time = this.counter.asReadonly();

    startTimer(startValue: number) {
        if (this.interval) return;
        this.counter.set(startValue);
        this.interval = this.runTimer(() => this.stopTimer());
    }

    stopTimer() {
        globalThis.clearInterval(this.interval);
        this.interval = undefined;
    }

    private runTimer(onStop: () => void): ReturnType<typeof setInterval> {
        return globalThis.setInterval(() => {
            if (this.time() > 0) {
                this.counter.update((value) => value - 1);
            } else {
                onStop();
            }
        }, TIMER_TICK_MS);
    }
}
