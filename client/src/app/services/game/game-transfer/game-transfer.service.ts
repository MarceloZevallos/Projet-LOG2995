import { Injectable } from '@angular/core';
import { Game } from '@common/game';
import { BehaviorSubject, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class GameTransferService {
  private gameSubject = new BehaviorSubject<Game | null>(null);
  currentGame$: Observable<Game | null> = this.gameSubject.asObservable();

  setGame(game: Game): void {
    this.gameSubject.next(game);
  }

  getGame(): Game | null {
    return this.gameSubject.value;
  }

  clearGame(): void {
    this.gameSubject.next(null);
  }
}