import { DestroyRef, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LobbyRemovalReason, SYSTEM_SENDER } from '@app/constants/lobby.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { ChatMessage, Lobby, LobbyPlayer } from '@app/services/lobby/lobby-client.types';
import { PartyService } from '@app/services/party/party.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { Character } from '@common/character';
import { GameMode } from '@common/party';
import { WAITING_STORAGE_KEYS } from './waiting-page.helpers';
import {
    createPlayerRemovedMessage,
    handleLobbyJoin,
    leaveCurrentLobby,
    notifyAndGoHome,
    syncPartyContext,
} from './waiting-page.runtime';

type WaitingRuntimeContext = Parameters<typeof handleLobbyJoin>[0];

const TEST_CHARACTER: Character = {
    attack: { base: 4, dice: 'd6' },
    avatar: 'athena.png',
    defense: { base: 3, dice: 'd4' },
    health: 6,
    name: 'Athena',
    speed: 4,
};
const EXPECTED_PLAYERS_COUNT = 3;

describe('waiting-page.runtime', () => {
    let lobbyClientSpy: jasmine.SpyObj<LobbyClientService>;
    let joinSocketServiceSpy: jasmine.SpyObj<JoinSocketService>;
    let notificationServiceSpy: jasmine.SpyObj<NotificationService>;
    let partyServiceSpy: jasmine.SpyObj<PartyService>;
    let routerSpy: jasmine.SpyObj<Router>;

    beforeEach(() => {
        sessionStorage.clear();

        const storedMessagesByLobby = new Map<string, ChatMessage[]>();

        lobbyClientSpy = jasmine.createSpyObj<LobbyClientService>('LobbyClientService', [
            'createLobby',
            'disconnect',
            'getStoredMessages',
            'joinLobby',
            'leaveLobby',
        ]);
        lobbyClientSpy.createLobby.and.returnValue(Promise.resolve({ status: 'ok' }));
        lobbyClientSpy.joinLobby.and.returnValue(Promise.resolve({ status: 'ok' }));
        lobbyClientSpy.getStoredMessages.and.callFake((lobbyId?: string) => {
            const key = lobbyId ?? '__local';
            const messages = storedMessagesByLobby.get(key) ?? [];
            storedMessagesByLobby.set(key, messages);
            return messages;
        });

        joinSocketServiceSpy = jasmine.createSpyObj<JoinSocketService>('JoinSocketService', ['cleanupSelections', 'getSocketId']);
        joinSocketServiceSpy.getSocketId.and.returnValue('join-socket-1');

        notificationServiceSpy = jasmine.createSpyObj<NotificationService>('NotificationService', ['showError', 'showSuccess']);
        partyServiceSpy = jasmine.createSpyObj<PartyService>('PartyService', ['buildSessionPlayer', 'clearParty', 'setContext']);
        partyServiceSpy.buildSessionPlayer.and.callFake((payload: object) => payload as never);
        routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);
        routerSpy.navigate.and.returnValue(Promise.resolve(true));
    });

    it('handleLobbyJoin should create a lobby for organizers and restore stored chat messages', () => {
        const context = createContext({
            avatar: 'avatar-host.png',
            lobbyId: '',
            organizer: true,
        });
        const ensureCurrentPlayerSpy = jasmine.createSpy('ensureCurrentPlayer');
        const storedMessages: ChatMessage[] = [{
            at: '2026-01-01T10:00:00.000Z',
            lobbyId: 'lobby-100',
            message: 'Bienvenue',
            name: SYSTEM_SENDER.name,
            userId: SYSTEM_SENDER.id,
        }];
        lobbyClientSpy.getStoredMessages.and.returnValue(storedMessages);

        handleLobbyJoin(context, {
            avatar: undefined,
            ensureCurrentPlayer: ensureCurrentPlayerSpy,
            lobbyId: 'lobby-100',
            name: 'Alice',
            organizer: true,
            resolveWaitingDisplayName: (name) => (name ?? '').trim(),
            userIdSuffixLength: 4,
        });

        expect(lobbyClientSpy.createLobby).toHaveBeenCalledWith(jasmine.objectContaining({
            avatar: 'avatar-host.png',
            joinSocketId: 'join-socket-1',
            lobbyId: 'lobby-100',
            userId: 'u-1',
        }));
        expect(ensureCurrentPlayerSpy).toHaveBeenCalledWith('Alice', 'avatar-host.png', true);
        expect(context.messages()).toEqual(storedMessages);
    });

    it('handleLobbyJoin should append a system message when participant join fails', async () => {
        const context = createContext({ organizer: false });
        lobbyClientSpy.joinLobby.and.returnValue(Promise.resolve({ message: 'Join failed', status: 'error' }));

        handleLobbyJoin(context, {
            avatar: 'avatar-player.png',
            ensureCurrentPlayer: jasmine.createSpy('ensureCurrentPlayer'),
            lobbyId: 'lobby-200',
            name: 'Bob',
            organizer: false,
            resolveWaitingDisplayName: (name) => (name ?? '').trim(),
            userIdSuffixLength: 4,
        });
        await Promise.resolve();

        const latestMessage = context.messages().at(-1);
        expect(latestMessage?.name).toBe(SYSTEM_SENDER.name);
        expect(latestMessage?.message).toBe('Join failed');
        expect(lobbyClientSpy.joinLobby).toHaveBeenCalledWith('lobby-200', 'u-1', 'Bob', 'avatar-player.png', 'join-socket-1');
    });

    it('syncPartyContext should build player and virtual player session payloads', () => {
        const context = createContext({ minPlayersStarting: 3 });
        context.players.set([
            {
                isOrganizer: true,
                name: 'Alice',
                socketId: 's-1',
                userId: 'u-1',
            },
            {
                avatar: 'vp.png',
                name: 'Virtuel',
                socketId: 's-2',
                userId: 'jv-1',
                virtualBonuses: { attribute: 'health', combat: 'attack' },
                virtualProfile: 'aggressive',
            },
        ]);
        context.messages.set([{
            at: '2026-01-01T10:00:00.000Z',
            message: 'Message de salle',
            name: 'Alice',
            userId: 'u-1',
        }]);

        const didSync = syncPartyContext(context);

        expect(didSync).toBeTrue();
        expect(partyServiceSpy.setContext).toHaveBeenCalled();

        const sessionPayload = partyServiceSpy.setContext.calls.mostRecent().args[0] as unknown as {
            expectedPlayers: number;
            player: { userId: string };
            virtualPlayers: { userId: string; isVirtual: boolean }[];
            waitingRoomMessages: { title: string }[];
        };
        expect(sessionPayload.expectedPlayers).toBe(EXPECTED_PLAYERS_COUNT);
        expect(sessionPayload.player.userId).toBe('u-1');
        expect(sessionPayload.virtualPlayers.length).toBe(1);
        expect(sessionPayload.virtualPlayers[0].userId).toBe('jv-1');
        expect(sessionPayload.virtualPlayers[0].isVirtual).toBeTrue();
        expect(sessionPayload.waitingRoomMessages[0].title).toBe('Alice');
    });

    it('notifyAndGoHome should cleanup state and navigate home when game is not starting', () => {
        const context = createContext({ gameStarting: false });
        sessionStorage.setItem(WAITING_STORAGE_KEYS.lobbyId, 'lobby-1');

        notifyAndGoHome(context, 'Erreur lobby');

        expect(notificationServiceSpy.showError).toHaveBeenCalledWith('Erreur lobby');
        expect(lobbyClientSpy.disconnect).toHaveBeenCalled();
        expect(partyServiceSpy.clearParty).toHaveBeenCalled();
        expect(joinSocketServiceSpy.cleanupSelections).toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith([APP_ROUTE_LINKS.home]);
        expect(sessionStorage.getItem(WAITING_STORAGE_KEYS.lobbyId)).toBeNull();
    });

    it('leaveCurrentLobby should send a keepalive request and avoid socket leave when sendBeacon succeeds', () => {
        const context = createContext({
            hasDispatchedLobbyExit: false,
            leaveLobbyOnUnloadUrl: 'http://localhost:3000/api/lobbies/leave',
            lobbyId: 'lobby-1',
        });
        spyOn(navigator, 'sendBeacon').and.returnValue(true);

        leaveCurrentLobby(context, true);

        expect(navigator.sendBeacon).toHaveBeenCalled();
        expect(lobbyClientSpy.leaveLobby).not.toHaveBeenCalled();
        expect(context.hasDispatchedLobbyExit).toBeTrue();
        expect(partyServiceSpy.clearParty).toHaveBeenCalled();
    });

    it('createPlayerRemovedMessage should map known reasons to explicit messages', () => {
        expect(createPlayerRemovedMessage('Alice', LobbyRemovalReason.KickedByOrganizer)).toContain('expulsé');
        expect(createPlayerRemovedMessage('Alice', LobbyRemovalReason.Disconnected)).toContain('quitté');
    });

    function createContext(overrides: Partial<WaitingRuntimeContext>): WaitingRuntimeContext {
        return {
            animationPreloadService: {} as AnimationPreloadService,
            avatar: 'avatar.png',
            character: TEST_CHARACTER,
            destroyRef: {} as DestroyRef,
            gameId: 'game-1',
            gameMode: GameMode.Classic,
            gameSize: 10,
            gameStarting: false,
            hasDispatchedLobbyExit: false,
            joinSocketService: joinSocketServiceSpy,
            leaveLobbyOnUnloadUrl: 'http://localhost:3000/api/lobbies/leave',
            lobby: signal<Lobby | null>(null),
            lobbyClient: lobbyClientSpy,
            lobbyId: 'lobby-1',
            maxPlayers: 4,
            messages: signal<ChatMessage[]>([]),
            minPlayersStarting: 2,
            name: 'Alice',
            notificationService: notificationServiceSpy,
            organizer: true,
            partyService: partyServiceSpy,
            players: signal<LobbyPlayer[]>([]),
            router: routerSpy,
            userId: 'u-1',
            ...overrides,
        } as WaitingRuntimeContext;
    }
});
