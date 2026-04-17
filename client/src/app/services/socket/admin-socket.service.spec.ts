import { AdminEvents } from '@common/admin-events';
import { AdminSocketService } from './admin-socket.service';

describe('AdminSocketService', () => {
    let service: AdminSocketService;
    let socketFactory: unknown;
    let handlers: Record<string, ((...args: unknown[]) => void)[]>;
    let socketSpy: jasmine.SpyObj<{
        on: (event: string, handler: (...args: unknown[]) => void) => void;
        off: (event: string) => void;
        disconnect: () => void;
    }> & { connected?: boolean };

    beforeEach(() => {
        handlers = {};
        socketSpy = jasmine.createSpyObj('socket', ['on', 'off', 'disconnect']);
        socketSpy.connected = true;

        socketSpy.on.and.callFake((event: string, handler: (...args: unknown[]) => void) => {
            handlers[event] = handlers[event] || [];
            handlers[event].push(handler);
        });

        socketSpy.off.and.callFake((event: string) => {
            delete handlers[event];
        });

        class TestAdminSocketService extends AdminSocketService {
            protected override createSocket() {
                return socketFactory as never;
            }
        }

        socketFactory = socketSpy;
        service = new TestAdminSocketService();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should emit when gamesUpdated event is received', (done) => {
        service.onGamesUpdated().subscribe(() => {
            expect(true).toBeTrue();
            done();
        });

        handlers[AdminEvents.GamesUpdated][0]();
    });

    it('should remove gamesUpdated listener when unsubscribed', () => {
        const subscription = service.onGamesUpdated().subscribe();

        subscription.unsubscribe();

        expect(socketSpy.off).toHaveBeenCalledWith(AdminEvents.GamesUpdated);
    });

    it('should recreate the socket after disconnect', () => {
        const nextSocket = jasmine.createSpyObj('nextSocket', ['on', 'off', 'disconnect']) as typeof socketSpy;
        nextSocket.on.and.callFake((event: string, handler: (...args: unknown[]) => void) => {
            handlers[event] = handlers[event] || [];
            handlers[event].push(handler);
        });
        nextSocket.off.and.callFake((event: string) => {
            delete handlers[event];
        });

        service.disconnect();
        socketFactory = nextSocket;
        service.onGamesUpdated().subscribe();

        expect(socketSpy.disconnect).toHaveBeenCalled();
        expect(nextSocket.on).toHaveBeenCalledWith(AdminEvents.GamesUpdated, jasmine.any(Function));
    });
});
