import { JoinableGame } from '@common/joinable-game';
import { JoinSocketService } from './join-socket.service';

describe('JoinSocketService', () => {
    let service: JoinSocketService;
    let socketFactory: unknown;

    let socketSpy: jasmine.SpyObj<{
        on: (event: string, handler: (...args: unknown[]) => void) => void;
        off: (event: string) => void;
        emit: (event: string, payload?: unknown) => void;
        disconnect: () => void;
    }> & { id?: string; connected?: boolean };

    let handlers: Record<string, ((...args: unknown[]) => void)[]>;

    beforeEach(() => {
        handlers = {};

        socketSpy = jasmine.createSpyObj('socket', ['on', 'off', 'emit', 'disconnect']);
        socketSpy.id = 'socket-1';
        socketSpy.connected = true;

        socketSpy.on.and.callFake((event: string, handler: (...args: unknown[]) => void) => {
            handlers[event] = handlers[event] || [];
            handlers[event].push(handler);
        });

        socketSpy.off.and.callFake((event: string) => {
            delete handlers[event];
        });

        class TestJoinSocketService extends JoinSocketService {
            protected override createSocket() {
                return socketFactory as never;
            }
        }

        socketFactory = socketSpy;
        service = new TestJoinSocketService();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });


    it('onJoinableGamesUpdated should emit when event is received', (done) => {
        service.onJoinableGamesUpdated().subscribe(() => {
            expect(true).toBeTrue();
            done();
        });

        handlers['joinableGamesUpdated'][0]();
    });

    it('onJoinableGamesUpdated unsubscribe should behave correctly', () => {
        const subscription = service.onJoinableGamesUpdated().subscribe();

        subscription.unsubscribe();

        expect(socketSpy.off).toHaveBeenCalledWith('joinableGamesUpdated');
    });

    it('onAvatarsUpdated should emit if event is caught', (done) => {
        const avatarState = { selectedAvatars: [], reservedAvatars: [] };
        service.onAvatarsUpdated().subscribe((state) => {
            expect(state).toEqual(avatarState);
            done();
        });

        handlers['reservedAvatarsUpdated'][0](avatarState);
    });

    it('getSocketId should return socket id', () => {
        expect(service.getSocketId()).toBe('socket-1');
    });

    it('disconnect should emit and disconnect', () => {
        service.disconnect();

        expect(socketSpy.emit).toHaveBeenCalledWith('disconnectPlayer');
        expect(socketSpy.disconnect).toHaveBeenCalled();
    });

    it('should recreate the socket after disconnect', () => {
        const nextSocket = jasmine.createSpyObj('nextSocket', ['on', 'off', 'emit', 'disconnect']) as typeof socketSpy;
        nextSocket.id = 'socket-2';
        nextSocket.connected = true;
        nextSocket.on.and.callFake((event: string, handler: (...args: unknown[]) => void) => {
            handlers[event] = handlers[event] || [];
            handlers[event].push(handler);
        });
        nextSocket.off.and.callFake((event: string) => {
            delete handlers[event];
        });

        service.disconnect();
        socketFactory = nextSocket;

        expect(service.getSocketId()).toBe('socket-2');
        expect(socketSpy.disconnect).toHaveBeenCalled();
    });


    it('cleanupSelections should emit disconnectPlayer', () => {
        service.cleanupSelections();

        expect(socketSpy.emit).toHaveBeenCalledWith('disconnectPlayer');
        expect(socketSpy.disconnect).not.toHaveBeenCalled();
    });

    it('joinRoom should emit joinRoom', () => {
        const joinableGame: JoinableGame = {
            _id: 'join-1',
            game: {
                _id: 'game-1',
                name: 'Game',
                description: 'desc',
                size: 10,
                mode: 1,
                grid: [],
                listIndex: 0,
                isHidden: false,
                lastModified: new Date(),
                objects: {
                    spawn: [],
                    attackSanctuaries: [],
                    healthSanctuaries: [],
                },
                previewImage: '',
            },
            roomId: 'room-1',
            playerSocketIds: [],
            characterCreationSocketIds: [],
            selectedAvatars: [],
            reservedAvatars: [],
        };

        service.joinRoom(joinableGame);

        expect(socketSpy.emit).toHaveBeenCalledWith('joinRoom', 'room-1');
    });

    it('joinCharacterCreation should emit joinCharacterCreation', () => {
        const joinableGame: JoinableGame = {
            _id: 'join-1',
            game: {
                _id: 'game-1',
                name: 'Game',
                description: 'desc',
                size: 10,
                mode: 1,
                grid: [],
                listIndex: 0,
                isHidden: false,
                lastModified: new Date(),
                objects: {
                    spawn: [],
                    attackSanctuaries: [],
                    healthSanctuaries: [],
                },
                previewImage: '',
            },
            roomId: 'room-1',
            playerSocketIds: [],
            characterCreationSocketIds: [],
            selectedAvatars: [],
            reservedAvatars: [],
        };

        service.joinCharacterCreation(joinableGame);

        expect(socketSpy.emit).toHaveBeenCalledWith('joinCharacterCreation', { joinableGameId: 'join-1' });

    });

    it('updateSelectedAvatars should emit avatarReservationRequest', () => {
        service.updateSelectedAvatars('join-1', 'avatar.png');

        expect(socketSpy.emit).toHaveBeenCalledWith('avatarReservationRequest', {
            joinableGameId: 'join-1',
            selectedAvatar: 'avatar.png',
        });
    });
});
