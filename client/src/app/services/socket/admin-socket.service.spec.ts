import { TestBed } from '@angular/core/testing';
import { AdminSocketService } from './admin-socket.service';

describe('AdminSocketService', () => {
    let service: AdminSocketService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(AdminSocketService);
    });

    afterEach(() => {
        service.disconnect();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should connect to socket on creation', () => {
        expect(service['socket']).toBeDefined();
        expect(service['socket'].connected).toBeDefined();
    });

    it('should create an observable for gamesUpdated events', () => {
        const observable = service.onGamesUpdated();
        expect(observable).toBeDefined();
    });

    it('should emit when gamesUpdated event is received', (done) => {
        const observable = service.onGamesUpdated();
        observable.subscribe(() => {
            expect(true).toBe(true);
            done();
        });
        service['socket'].emit('gamesUpdated');
        const listeners = service['socket'].listeners('gamesUpdated');
        if (listeners.length > 0) {
            (listeners[0] as () => void)();
        }
    });

    it('should remove gamesUpdated listener when unsubscribed', () => {
        spyOn(service['socket'], 'off');
        const subscription = service.onGamesUpdated().subscribe();
        subscription.unsubscribe();
        expect(service['socket'].off).toHaveBeenCalledWith('gamesUpdated');
    });

    it('should disconnect socket when disconnect is called', () => {
        spyOn(service['socket'], 'disconnect');
        service.disconnect();
        expect(service['socket'].disconnect).toHaveBeenCalled();
    });
});
