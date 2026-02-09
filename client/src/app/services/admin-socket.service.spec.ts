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

    it('should disconnect socket when disconnect is called', () => {
        spyOn(service['socket'], 'disconnect');
        service.disconnect();
        expect(service['socket'].disconnect).toHaveBeenCalled();
    });
});
