export class MinHeap<T> {
    private readonly heap: [number, T][] = [];

    get size(): number {
        return this.heap.length;
    }

    isEmpty(): boolean {
        return this.heap.length === 0;
    }

    enqueue(priority: number, value: T): void {
        this.heap.push([priority, value]);
        this.bubbleUp(this.heap.length - 1);
    }

    dequeue(): T | null {
        if (this.isEmpty()) return null;
        const top = this.heap[0][1];
        const last = this.heap.pop();
        if (!last) return null;
        if (!this.isEmpty()) {
            this.heap[0] = last;
            this.sinkDown(0);
        }
        return top;
    }

    private bubbleUp(index: number): void {
        while (index > 0) {
            const parentIndex = Math.floor((index - 1) / 2);
            if (this.heap[parentIndex][0] <= this.heap[index][0])
                break;
            [this.heap[parentIndex], this.heap[index]] = [this.heap[index], this.heap[parentIndex]];
            index = parentIndex;
        }
    }

    private sinkDown(index: number): void {
        const length = this.heap.length;
        while (true) {
            let smallest = index;
            const left = 2 * index + 1;
            const right = 2 * index + 2;
            if (left < length && this.heap[left][0] < this.heap[smallest][0])
                smallest = left;
            if (right < length && this.heap[right][0] < this.heap[smallest][0])
                smallest = right;
            if (smallest === index) break;
            [this.heap[smallest], this.heap[index]] = [this.heap[index], this.heap[smallest]];
            index = smallest;
        }
    }
}
