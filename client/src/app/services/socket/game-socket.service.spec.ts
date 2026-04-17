import { CombatPosture, GameMode } from '@common/party';
import { TestBed } from '@angular/core/testing';
import { GameSocketService } from './game-socket.service';

describe('GameSocketService', () => {
    let service: GameSocketService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(GameSocketService);
    });

    afterEach(() => {
        service.disconnect();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should create an observable for sessionUpdated events', () => {
        expect(service.onSessionUpdated()).toBeDefined();
    });

    it('should create an observable for inspectResult events', () => {
        expect(service.onInspectResult()).toBeDefined();
    });

    it('should create an observable for combat updates', () => {
        expect(service.onCombatUpdated()).toBeDefined();
    });

    it('should remove sessionUpdated listener on unsubscribe', () => {
        const socket = (service as unknown as { socket: { off: (event: string) => void } }).socket;
        spyOn(socket, 'off');
        const subscription = service.onSessionUpdated().subscribe();
        subscription.unsubscribe();
        expect(socket.off).toHaveBeenCalledWith('sessionUpdated');
    });

    it('should emit createSession, executeAttack, chooseCombatPosture, completeCombatRoundAnimation and setInteractionAvailability events', () => {
        const socket = (service as unknown as { socket: { emit: (event: string, payload: unknown) => void } }).socket;
        spyOn(socket, 'emit');

        service.createSession({
            partyId: 'party-test',
            gameId: 'game-test',
            mode: GameMode.Classic,
            host: {
                attributes: {
                    id: 'host',
                    name: 'host',
                    avatar: 'avatar.png',
                    stats: {
                        maxHealth: 6,
                        speed: 6,
                        attack: 4,
                        defense: 4,
                    },
                    dice: {
                        attack: 'D4',
                        defense: 'D6',
                    },
                    initialSpawn: { row: 0, col: 0 },
                },
                state: {
                    position: { row: 0, col: 0 },
                    health: 6,
                    movementLeft: 6,
                    actionLeft: 1,
                    victories: 0,
                    team: null,
                    active: true,
                    carriedFlag: undefined,
                    spawn: { row: 0, col: 0 },
                    buff: {
                        attack: {},
                        health: {},
                    },
                },
            },
            sanctuaries: [],
            spawnPoints: [{ row: 0, col: 0 }],
            grid: [[0]],
            objects: { spawn: [{ row: 0, col: 0 }] },
        });

        service.setInteractionAvailability({
            partyId: 'party-test',
            playerId: 'host',
            canMove: false,
            canAct: false,
        });

        service.executeAttack({
            partyId: 'party-test',
            attackerId: 'host',
            targetId: 'p2',
        });

        service.chooseCombatPosture({
            partyId: 'party-test',
            playerId: 'host',
            posture: CombatPosture.Offensive,
        });

        service.completeCombatRoundAnimation({
            partyId: 'party-test',
            playerId: 'host',
            round: 1,
        });

        expect(socket.emit).toHaveBeenCalledWith('createSession', jasmine.any(Object));
        expect(socket.emit).toHaveBeenCalledWith('executeAttack', jasmine.any(Object));
        expect(socket.emit).toHaveBeenCalledWith('chooseCombatPosture', jasmine.any(Object));
        expect(socket.emit).toHaveBeenCalledWith('completeCombatRoundAnimation', jasmine.any(Object));
        expect(socket.emit).toHaveBeenCalledWith('setInteractionAvailability', jasmine.any(Object));
    });
});
