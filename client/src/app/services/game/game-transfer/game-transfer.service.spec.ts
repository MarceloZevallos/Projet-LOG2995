import { TestBed } from '@angular/core/testing';
import { GameTransferService } from '@app/services/game/game-transfer/game-transfer.service';
import { Game } from '@common/game';

describe('GameTransferService', () => {
    let service: GameTransferService;

    const mockGame: Game = {
        name: 'Test Game',
        description: 'Test Description',
        size: 10,
        mode: 1,
        grid: [[0]],
        listIndex: 0,
        isHidden: false,
        lastModified: new Date(0),
        previewImage: '',
        objects: { spawn: [] },
    };

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(GameTransferService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('getGame should return null by default', () => {
        expect(service.getGame()).toBeNull();
    });

    it('setGame should update current game', () => {
        service.setGame(mockGame);

        expect(service.getGame()).toEqual(mockGame);
    });

    it('currentGame$ should emit the latest game', () => {
        const emittedValues: (Game | null)[] = [];
        const subscription = service.currentGame$.subscribe((value) => {
            emittedValues.push(value);
        });

        service.setGame(mockGame);

        expect(emittedValues[emittedValues.length - 1]).toEqual(mockGame);
        subscription.unsubscribe();
    });

    it('clearGame should reset current game to null', () => {
        service.setGame(mockGame);

        service.clearGame();

        expect(service.getGame()).toBeNull();
    });
});
