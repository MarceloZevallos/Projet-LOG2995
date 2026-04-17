import { DestroyRef, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { LobbyRemovalReason, LobbyRemovalReasonCode, SYSTEM_SENDER } from '@app/constants/lobby.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import {
    clearWaitingState,
} from '@app/pages/waiting-page/waiting-page.helpers';
import {
    buildVirtualSessionPlayers,
    isCurrentUserOrganizer,
    storeWaitingState,
} from '@app/pages/waiting-page/waiting-page.runtime.helpers';
import {
    appendSortedMessage,
    buildWaitingRoomMessages,
    normalizeLobbyState,
} from '@app/pages/waiting-page/waiting-page.utils';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { ChatMessage, Lobby, LobbyPlayer } from '@app/services/lobby/lobby-client.types';
import { PartyService } from '@app/services/party/party.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { dispatchKeepaliveJsonRequest } from '@app/utils/keepalive-request.util';
import { Character } from '@common/character';
import { GameMode } from '@common/party';

interface WaitingPageRuntimeContext {
    animationPreloadService: AnimationPreloadService;
    avatar: string;
    character?: Character;
    destroyRef: DestroyRef;
    gameId: string;
    gameMode?: GameMode;
    gameSize?: number;
    gameStarting: boolean;
    hasDispatchedLobbyExit: boolean;
    joinSocketService: JoinSocketService;
    leaveLobbyOnUnloadUrl: string;
    lobby: WritableSignal<Lobby | null>;
    lobbyClient: LobbyClientService;
    lobbyId: string;
    maxPlayers?: number;
    messages: WritableSignal<ChatMessage[]>;
    minPlayersStarting: number;
    name: string;
    notificationService: NotificationService;
    organizer: boolean;
    partyService: PartyService;
    players: WritableSignal<LobbyPlayer[]>;
    router: Router;
    userId: string;
}

interface HandleLobbyJoinArgs {
    avatar: string | undefined;
    ensureCurrentPlayer: (name: string, avatar: string, isOrganizer: boolean) => void;
    lobbyId: string;
    name: string | undefined;
    organizer: boolean;
    resolveWaitingDisplayName: (name: string | undefined, userId: string, userIdSuffixLength: number) => string;
    userIdSuffixLength: number;
}

type PlayerRemovedMessageFactory = (name: string, reason: LobbyRemovalReasonCode) => string;

export function handleLobbyJoin(
    context: WaitingPageRuntimeContext,
    joinArgs: HandleLobbyJoinArgs,
): void {
    const resolvedName = joinArgs.resolveWaitingDisplayName(joinArgs.name, context.userId, joinArgs.userIdSuffixLength);
    const resolvedAvatar = joinArgs.avatar || context.avatar;

    context.lobbyId = joinArgs.lobbyId;
    applyIdentity(context, resolvedName, resolvedAvatar);
    joinArgs.ensureCurrentPlayer(context.name, context.avatar, joinArgs.organizer);

    if (joinArgs.organizer) {
        const joinSocketId = context.joinSocketService.getSocketId();
        context.lobbyClient.createLobby({
            lobbyId: joinArgs.lobbyId,
            userId: context.userId,
            name: context.name,
            avatar: context.avatar,
            gameId: context.gameId,
            gameMode: context.gameMode,
            joinSocketId,
            maxPlayers: context.maxPlayers,
        }).then((response) => {
            if (response?.status === 'error') {
                appendMessage(context, {
                    userId: SYSTEM_SENDER.id,
                    name: SYSTEM_SENDER.name,
                    message: response.message || 'Impossible de creer la salle',
                    at: new Date().toISOString(),
                });
            }
        });
    } else {
        context.lobbyClient.joinLobby(
            joinArgs.lobbyId,
            context.userId,
            context.name,
            context.avatar,
            context.joinSocketService.getSocketId(),
        ).then((response) => {
            if (response?.status === 'error') {
                appendMessage(context, {
                    userId: SYSTEM_SENDER.id,
                    name: SYSTEM_SENDER.name,
                    message: response.message || 'Impossible de rejoindre la salle',
                    at: new Date().toISOString(),
                });
            }
        });
    }

    const storedMessages = context.lobbyClient.getStoredMessages(joinArgs.lobbyId);
    if (storedMessages?.length) {
        context.messages.set(storedMessages);
    }
}

export function handleLocalJoin(
    context: WaitingPageRuntimeContext,
    name: string,
    avatar: string | undefined,
    ensureCurrentPlayer: (name: string, avatar: string, isOrganizer: boolean) => void,
): void {
    const resolvedAvatar = avatar || '';
    applyIdentity(context, name, resolvedAvatar);

    const storedMessages = context.lobbyClient.getStoredMessages();
    if (storedMessages?.length) {
        context.messages.set(storedMessages);
    }

    const alreadyJoined = context.players().some((player) => player.userId === context.userId);
    if (alreadyJoined) {
        return;
    }

    ensureCurrentPlayer(name, resolvedAvatar, context.players().length === 0);
}

export function subscribeToLobbyEvents(
    context: WaitingPageRuntimeContext,
    createPlayerRemovedMessageFactory: PlayerRemovedMessageFactory,
): void {
    const preloadedAvatarPaths = new Set<string>();

    context.lobbyClient
        .onLobbyState()
        .pipe(takeUntilDestroyed(context.destroyRef))
        .subscribe((lobbyState) => {
            applyLobbyState(context, lobbyState);
            const incomingPlayers = lobbyState?.players || [];
            const organizers = incomingPlayers.filter((player) => !!player.isOrganizer);
            const otherPlayers = incomingPlayers.filter((player) => !player.isOrganizer);
            context.players.set([...organizers, ...otherPlayers]);

            const avatarPathsToPreload = [
                ...incomingPlayers.map((player) => player.avatar),
                context.avatar,
                context.character?.avatar,
            ]
                .map((avatarPath) => avatarPath?.trim() ?? '')
                .filter((avatarPath) => avatarPath.length > 0 && !preloadedAvatarPaths.has(avatarPath));

            for (const avatarPath of avatarPathsToPreload) {
                preloadedAvatarPaths.add(avatarPath);
            }

            if (avatarPathsToPreload.length) {
                void preloadWaitingAnimations(context.animationPreloadService, ...avatarPathsToPreload);
            }
            syncPartyContext(context);
        });

    context.lobbyClient
        .onPlayerRemoved()
        .pipe(takeUntilDestroyed(context.destroyRef))
        .subscribe((player) => {
            const removalMessage = createPlayerRemovedMessageFactory(player.name, player.reason);
            context.notificationService.showInfo(removalMessage);
            context.players.update((players) => players.filter((currentPlayer) => currentPlayer.userId !== player.userId));
        });

    context.lobbyClient
        .onChat()
        .pipe(takeUntilDestroyed(context.destroyRef))
        .subscribe((message) => {
            appendMessage(context, message);
        });

    context.lobbyClient
        .onKicked()
        .pipe(takeUntilDestroyed(context.destroyRef))
        .subscribe(() => {
            notifyAndGoHome(context, "Vous avez été expulsé de la salle par l'organisateur.");

        });

    context.lobbyClient
        .onLobbyCancelled()
        .pipe(takeUntilDestroyed(context.destroyRef))
        .subscribe((payload) => {
            notifyAndGoHome(context, payload.message || "La salle a été annulée par l'organisateur.");
        });

    context.lobbyClient
        .onLobbyClosed()
        .pipe(takeUntilDestroyed(context.destroyRef))
        .subscribe(() => {
            notifyAndGoHome(context, 'La salle a été fermée');
        });

    context.lobbyClient
        .onStart()
        .pipe(takeUntilDestroyed(context.destroyRef))
        .subscribe((payload) => {
            context.gameStarting = true;
            context.notificationService.showSuccess('La partie démarre');
            if (!syncPartyContext(context, payload.lobbyId)) {
                context.gameStarting = false;
                context.notificationService.showError('Impossible de preparer la partie.');
                return;
            }
            void context.router.navigate([APP_ROUTE_LINKS.game]);
        });
}

export function syncPartyContext(context: WaitingPageRuntimeContext, overrideLobbyId?: string): boolean {
    if (!context.character || !context.gameId || !context.name || !context.userId) {
        return false;
    }

    const partyId = overrideLobbyId || context.lobbyId;
    if (!partyId) {
        return false;
    }

    context.partyService.setContext({
        partyId,
        gameId: context.gameId,
        gameMode: context.gameMode ?? GameMode.Classic,
        expectedPlayers: Math.max(context.players().length, context.minPlayersStarting),
        debugMode: false,
        waitingRoomMessages: buildWaitingRoomMessages(context.messages()),
        player: context.partyService.buildSessionPlayer({
            userId: context.userId,
            name: context.name,
            avatar: context.avatar || context.character.avatar,
            character: context.character,
            isOrganizer: context.organizer || isCurrentUserOrganizer(context.players(), context.userId),
        }),
        virtualPlayers: buildVirtualSessionPlayers(context.players(), context.partyService),
    });
    return true;
}

export function appendMessage(context: WaitingPageRuntimeContext, message: ChatMessage): void {
    context.messages.update((messages) => appendSortedMessage(messages, message));
    context.lobbyClient.getStoredMessages(context.lobbyId || undefined)?.push(message);
}

export function createPlayerRemovedMessage(name: string, reason: LobbyRemovalReasonCode): string {
    switch (reason) {
        case LobbyRemovalReason.Disconnected:
            return `${name} a quitté la salle.`;
        case LobbyRemovalReason.KickedByOrganizer:
            return `${name} a été expulsé de la salle.`;
        case LobbyRemovalReason.Left:
            return `${name} a quitté la salle.`;
        default:
            return `${name} n'est plus dans la salle.`;
    }
}

export function notifyAndGoHome(context: WaitingPageRuntimeContext, message: string): void {
    if (context.gameStarting) {
        return;
    }

    context.notificationService.showError(message);
    context.lobbyClient.disconnect();
    clearWaitingState(sessionStorage);
    context.partyService.clearParty();
    context.joinSocketService.cleanupSelections();
    void context.router.navigate([APP_ROUTE_LINKS.home]);
}

export function leaveCurrentLobby(context: WaitingPageRuntimeContext, preferKeepaliveRequest = false): void {
    if (context.hasDispatchedLobbyExit || !context.lobbyId) return;

    context.hasDispatchedLobbyExit = true;
    clearWaitingState(sessionStorage);
    context.partyService.clearParty();
    if (preferKeepaliveRequest) {
        const keepaliveSent = dispatchKeepaliveJsonRequest(context.leaveLobbyOnUnloadUrl, {
            lobbyId: context.lobbyId,
            userId: context.userId,
        });
        if (keepaliveSent) {
            return;
        }
    }

    context.lobbyClient.leaveLobby(context.lobbyId);
}

export function preloadWaitingAnimations(
    animationPreloadService: AnimationPreloadService,
    ...avatarPaths: (string | null | undefined)[]
): Promise<void> {
    return animationPreloadService.preloadAvatarAnimationsForAvatars(avatarPaths);
}

function applyIdentity(context: WaitingPageRuntimeContext, name?: string, avatar?: string): void {
    if (name) context.name = name;
    if (avatar) context.avatar = avatar;
}

function applyLobbyState(context: WaitingPageRuntimeContext, lobby: Lobby): void {
    const normalizedLobby = normalizeLobbyState(lobby, context.gameSize);
    context.lobby.set(normalizedLobby);
    context.lobbyId = normalizedLobby.id;
    const currentPlayer = normalizedLobby.players.find((player) => player.userId === context.userId);
    if (currentPlayer) {
        context.name = currentPlayer.name;
        context.avatar = currentPlayer.avatar || context.avatar;
        context.organizer = !!currentPlayer.isOrganizer;
    }
    if (typeof normalizedLobby.maxPlayers === 'number') {
        context.maxPlayers = normalizedLobby.maxPlayers;
    }
    if (normalizedLobby.gameId) {
        context.gameId = normalizedLobby.gameId;
    }
    if (normalizedLobby.gameMode) {
        context.gameMode = normalizedLobby.gameMode;
    }
    storeWaitingState({
        avatar: context.avatar,
        character: context.character,
        gameId: context.gameId,
        gameMode: context.gameMode,
        gameSize: context.gameSize,
        lobbyId: context.lobbyId,
        maxPlayers: context.maxPlayers,
        name: context.name,
        organizer: context.organizer,
        players: context.players(),
        userId: context.userId,
    });
}
