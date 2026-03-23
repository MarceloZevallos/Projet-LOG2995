import { Injectable, signal, WritableSignal } from '@angular/core';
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
        this.interval = this.runTimer(this.counter, () => this.stopTimer());
    }

    stopTimer() {
        globalThis.clearInterval(this.interval);
        this.interval = undefined;
    }

    private runTimer(counter: WritableSignal<number>, onStop: () => void): ReturnType<typeof setInterval> {
        return globalThis.setInterval(() => {
            if (counter() > 0) {
                counter.update((value) => value - 1);
            } else {
                onStop();
            }
        }, TIMER_TICK_MS);
    }
}
