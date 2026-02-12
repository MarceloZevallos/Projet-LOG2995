import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SelectorItem } from '@app/interfaces/selector-item';

type CountedItem = SelectorItem & { maxAmount: number; placedAmount: number };

@Component({
    selector: 'app-selector-item',
    imports: [],
    templateUrl: './selector-item.component.html',
    styleUrl: './selector-item.component.scss',
})
export class SelectorItemComponent {
    @Input({ required: true }) item!: SelectorItem;
    @Output() itemClicked = new EventEmitter<SelectorItem>();

    get remainingCount(): number | null {
        if (!this.isCountedItem(this.item)) return null;
        return this.item.maxAmount - this.item.placedAmount;
    }

    get showCount(): boolean {
        return this.remainingCount !== null;
    }

    onClick(): void {
        this.itemClicked.emit(this.item);
    }

    private isCountedItem(item: SelectorItem): item is CountedItem {
        const candidate = item as CountedItem;
        return typeof candidate.maxAmount === 'number' && typeof candidate.placedAmount === 'number';
    }
    isUsed(): boolean {
        if (!this.isCountedItem(this.item)) return false;
        return this.item.placedAmount === this.item.maxAmount;
    }
}
