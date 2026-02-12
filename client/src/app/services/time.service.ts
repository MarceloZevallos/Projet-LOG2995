import { Injectable, Signal, signal, WritableSignal } from '@angular/core';

@Injectable({
    providedIn: 'root',
})
export class TimeService {
    private interval: ReturnType<typeof setInterval> | undefined;
    private readonly tick = 1000;

    private readonly counter = signal(0);
    readonly time = this.counter.asReadonly();

    private readonly extraTimers = new Map<string, { counter: WritableSignal<number>; interval?: ReturnType<typeof setInterval> }>();

    startTimer(startValue: number) {
        if (this.interval) return;
        this.counter.set(startValue);
        this.interval = this.runTimer(this.counter, () => this.stopTimer());
    }

    stopTimer() {
        globalThis.clearInterval(this.interval);
        this.interval = undefined;
    }

    startTimerFor(id: string, startValue: number): void {
        const timer = this.getOrCreateTimer(id);
        if (timer.interval) return;
        timer.counter.set(startValue);
        timer.interval = this.runTimer(timer.counter, () => this.stopTimerFor(id));
    }

    stopTimerFor(id: string): void {
        const timer = this.extraTimers.get(id);
        if (!timer) return;
        globalThis.clearInterval(timer.interval);
        timer.interval = undefined;
        this.extraTimers.delete(id);
    }

    timeFor(id: string): Signal<number> {
        return this.getOrCreateTimer(id).counter.asReadonly();
    }

    private runTimer(counter: WritableSignal<number>, onStop: () => void): ReturnType<typeof setInterval> {
        return globalThis.setInterval(() => {
            if (counter() > 0) {
                counter.update((value) => value - 1);
            } else {
                onStop();
            }
        }, this.tick);
    }

    private getOrCreateTimer(id: string): { counter: WritableSignal<number>; interval?: ReturnType<typeof setInterval> } {
        const existing = this.extraTimers.get(id);
        if (existing) return existing;
        const created = { counter: signal(0), interval: undefined };
        this.extraTimers.set(id, created);
        return created;
    }
}
