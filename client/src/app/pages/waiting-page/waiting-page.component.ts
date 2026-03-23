import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ChatBoxComponent } from '@app/components/chat-box/chat-box.component';
import { LOBBY_REASONS, SYSTEM_SENDER } from '@app/constants/lobby.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
/* eslint-disable max-lines */
import { Component, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import {
    clearWaitingState,
    formatTime,
    getAuthorColor,
    getInitials,
    parseOptionalNumber,
    persistWaitingState,
    readWaitingState,
    WaitingState,
} from '@app/pages/waiting-page/waiting-page.helpers';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import {
    ChatMessage,
    Lobby,
    LobbyClientService,
    LobbyPlayer,
} from '@app/services/lobby/lobby-client.service';
import { PartyService } from '@app/services/party/party.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { Character } from '@common/character';
import { Message } from '@common/message';


@Component({
    selector: 'app-waiting-page',
    templateUrl: './waiting-page.component.html',
    styleUrls: ['./waiting-page.component.scss'],
    standalone: true,
    imports: [CommonModule, ChatBoxComponent],
})
export class WaitingPageComponent implements OnInit, OnDestroy {
    private readonly destroyRef = inject(DestroyRef);
    private readonly lobbyClient = inject(LobbyClientService);
    private readonly notificationService = inject(NotificationService);
    private readonly partyService = inject(PartyService);
    private readonly router = inject(Router);
    private readonly joinSocketService = inject(JoinSocketService);

    readonly lobby = signal<Lobby | null>(null);
    readonly players = signal<LobbyPlayer[]>([]);
    readonly messages = signal<ChatMessage[]>([]);
    readonly waitingState = signal<WaitingState | null>(null);

    readonly formatTime = formatTime;
    readonly getInitials = getInitials;
    readonly getAuthorColor = getAuthorColor;
    readonly routeLinks = APP_ROUTE_LINKS;

    lobbyId = '';
    name = '';
    avatar = '';

    readonly minPlayersStarting = 2;
    readonly userIdLength = 7;
    readonly userIdStart = 2;
    readonly userIdSuffixLength = 4;
    private readonly encodingRadix = 36;
    readonly userMessageMaxLength = 200;

    private gameId = '';
    private maxPlayers?: number;
    private character?: Character;
    private organizer = false;
    private gameStarting = false;
    private readonly pageHideHandler = () => {
        clearWaitingState(sessionStorage);
    };

    private userId = '';

    private ensureCurrentPlayer(name: string, avatar: string, isOrganizer: boolean): void {
        const existing = this.players();
        const currentPlayer: LobbyPlayer = {
            socketId: '',
            userId: this.userId,
            name,
            avatar,
            isOrganizer,
        };

        const index = existing.findIndex((player) => player.userId === this.userId);
        if (index === -1) {
            this.players.set([...existing, currentPlayer]);
            return;
        }

        const updated = [...existing];
        updated[index] = { ...updated[index], ...currentPlayer };
        this.players.set(updated);
    }

    ngOnInit(): void {
        window.addEventListener('pagehide', this.pageHideHandler);

        this.lobbyClient.connect();
        this.subscribeToLobbyEvents();

        const context = this.resolveInitialContext();
        this.waitingState.set(context);
        this.gameId = context.gameId || '';
        this.maxPlayers = parseOptionalNumber(context.maxPlayers) ?? this.maxPlayers;
        this.character = context.character ?? undefined;
        this.organizer = this.readBoolean(context.organizer) || false;
        this.userId = context.userId || this.generateUserId();

        if (context.lobbyId) {
            this.handleLobbyJoin(context.lobbyId, context.name, context.avatar, this.organizer);
            return;
        }

        if (context.name) {
            this.handleLocalJoin(context.name, context.avatar);
            return;
        }

        void this.router.navigate([APP_ROUTE_LINKS.home]);
    }


    private resolveInitialContext(): WaitingState {
        const state = window.history.state || {};
        return readWaitingState(state, sessionStorage);
    }

    private readBoolean(value: unknown): boolean {
        return value === true || value === 'true';
    }

    private handleLobbyJoin(lobbyId: string, name: string | undefined, avatar: string | undefined, organizer: boolean): void {
        const fallbackName = `Joueur-${this.userId.slice(-this.userIdSuffixLength)}`;
        const resolvedName = (name || fallbackName).trim();
        const resolvedAvatar = avatar || this.avatar;

        this.lobbyId = lobbyId;
        this.applyIdentity(resolvedName, resolvedAvatar);
        this.ensureCurrentPlayer(this.name, this.avatar, organizer);

        if (organizer) {
            const joinSocketId = this.joinSocketService.getSocketId();
            this.lobbyClient.createLobby({
                lobbyId,
                userId: this.userId,
                name: this.name,
                avatar: this.avatar,
                joinSocketId,
            }).then((response) => {
                if (response?.status === 'error') {
                    this.appendMessage({
                        userId: SYSTEM_SENDER.id,
                        name: SYSTEM_SENDER.name,
                        message: response.message || 'Impossible de créer la salle',
                        at: new Date().toISOString(),
                    });
                }
            });
        } else {
            this.lobbyClient.joinLobby(lobbyId, this.userId, this.name, this.avatar, this.joinSocketService.getSocketId()).then((response) => {
                if (response?.status === 'error') {
                    this.appendMessage({
                        userId: SYSTEM_SENDER.id,
                        name: SYSTEM_SENDER.name,
                        message: response.message || 'Impossible de rejoindre la salle',
                        at: new Date().toISOString(),
                    });
                }
            });
        }

        const stored = this.lobbyClient.getStoredMessages(lobbyId);
        if (stored && stored.length) this.messages.set(stored);
    }

    private handleLocalJoin(name: string, avatar: string | undefined): void {
        const resolvedAvatar = avatar || '';
        this.applyIdentity(name, resolvedAvatar);

        const storedLocal = this.lobbyClient.getStoredMessages();
        if (storedLocal && storedLocal.length) this.messages.set(storedLocal);

        const existing = this.players();
        const already = existing.some((player) => player.userId === this.userId);
        if (!already) {
            this.ensureCurrentPlayer(name, resolvedAvatar, existing.length === 0);

            const joinMsg: ChatMessage = {
                userId: SYSTEM_SENDER.id,
                name: SYSTEM_SENDER.name,
                message: `${name} a rejoint la salle`,
                at: new Date().toISOString(),
            };
            this.lobbyClient.appendLocalMessage(undefined, joinMsg);
        }
    }

    ngOnDestroy(): void {
        window.removeEventListener('pagehide', this.pageHideHandler);
        if (this.gameStarting) return;
        this.lobbyClient.disconnect();
        clearWaitingState(sessionStorage);
    }

    leaveLobby(): void {
        if (this.lobbyId) {
            this.lobbyClient.leaveLobby(this.lobbyId);
        }
        this.joinSocketService.cleanupSelections();
        clearWaitingState(sessionStorage);
        this.partyService.clearParty();
        void this.router.navigate(['/home']);
    }

    canChat(): boolean {
        return this.players().some((player) => player.userId === this.userId);
    }

    onChatMessageSent(text: string): void {
        this.handleChatMessageSent(text);
    }

    handleChatMessageSent(text: string): void {
        if (!this.canChat() || !text) return;
        if (text.length > this.userMessageMaxLength) {
            this.notificationService.showError(
                `Le message doit contenir au maximum ${this.userMessageMaxLength} caractères.`,
            );
            return;
        }

        if (!this.lobbyId) {
            const localPlayer = this.players().find((player) => player.userId === this.userId);
            const message: ChatMessage = {
                userId: this.userId,
                name: localPlayer?.name || this.name || 'Moi',
                message: text,
                at: new Date().toISOString(),
            };
            this.lobbyClient.appendLocalMessage(undefined, message);
            return;
        }

        this.lobbyClient.sendChat(this.lobbyId, this.userId, text);
    }

    sendMessageFromChat(text: string): void {
        this.handleChatMessageSent(text);
    }

    isOrganizer(): boolean {
        return this.players().some((player) => player.userId === this.userId && player.isOrganizer === true);
    }

    kick(userId: string): void {
        if (!this.lobbyId) {
            const removedPlayer = this.players().find((player) => player.userId === userId);
            this.players.update((players) => players.filter((player) => player.userId !== userId));
            this.appendMessage({
                userId: SYSTEM_SENDER.id,
                name: SYSTEM_SENDER.name,
                message: `${removedPlayer?.name || 'Un joueur'} a été expulsé`,
                at: new Date().toISOString(),
            });
            return;
        }

        this.lobbyClient.kickPlayer(this.lobbyId, userId);
    }

    lock(): void {
        if (this.lobbyId) this.lobbyClient.lockLobby(this.lobbyId);
    }

    unlock(): void {
        if (this.lobbyId) this.lobbyClient.unlockLobby(this.lobbyId);
    }

    addVirtualPlayer(): void {
        if (!this.lobbyId || !this.isOrganizer()) return;
        this.lobbyClient.addVirtualPlayer(this.lobbyId).then((response) => {
            if (response?.status === 'error') {
                this.notificationService.showError(response.message || 'Impossible de générer un joueur virtuel');
            }
        });
    }

    start(): void {
        if (!this.lobbyId) return;
        this.syncPartyContext(this.lobbyId);
        this.lobbyClient.startGame(this.lobbyId);
    }

    private subscribeToLobbyEvents(): void {
        this.lobbyClient
            .onLobbyState()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((lobbyState) => {
                this.applyLobbyState(lobbyState);
                const incoming = lobbyState?.players || [];
                const organizers = incoming.filter((player) => !!player.isOrganizer);
                const others = incoming.filter((player) => !player.isOrganizer);
                this.players.set([...organizers, ...others]);
                this.syncPartyContext();
            });

        this.lobbyClient
            .onPlayerRemoved()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((player) => {
                const message = this.createPlayerRemovedMessage(player.name, player.reason);
                this.appendMessage(message);
                this.players.update((players) => players.filter((currentPlayer) => currentPlayer.userId !== player.userId));
            });

        this.lobbyClient
            .onChat()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((message) => {
                this.appendMessage(message);
            });

        this.lobbyClient
            .onKicked()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                this.notifyAndGoHome('Vous avez été exclu de la salle');
            });

        this.lobbyClient
            .onLobbyCancelled()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((payload) => {
                this.notifyAndGoHome(payload.message || "La salle a été annulée par l'organisateur.");
            });

        this.lobbyClient
            .onLobbyClosed()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                this.notifyAndGoHome('La salle a été fermée');
            });

        this.lobbyClient
            .onStart()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((payload) => {
                this.gameStarting = true;
                this.notificationService.showSuccess('La partie demarre');
                if (!this.syncPartyContext(payload.lobbyId)) {
                    this.gameStarting = false;
                    this.notificationService.showError('Impossible de préparer la partie.');
                    return;
                }
                void this.router.navigate([APP_ROUTE_LINKS.game]);
            });
    }

    private applyIdentity(name?: string, avatar?: string): void {
        if (name) this.name = name;
        if (avatar) this.avatar = avatar;
    }

    private applyLobbyState(lobby: Lobby): void {
        this.lobby.set(lobby);
        this.lobbyId = lobby.id;
        const currentPlayer = lobby.players.find((player) => player.userId === this.userId);
        if (currentPlayer) {
            this.name = currentPlayer.name;
            this.avatar = currentPlayer.avatar || this.avatar;
            this.organizer = !!currentPlayer.isOrganizer;
        }
        if (typeof lobby.maxPlayers === 'number') {
            this.maxPlayers = lobby.maxPlayers;
        }
        if (lobby.gameId) {
            this.gameId = lobby.gameId;
        }
        this.storeWaitingState();
    }

    private storeWaitingState(): void {
        persistWaitingState(sessionStorage, {
            lobbyId: this.lobbyId,
            userId: this.userId,
            gameId: this.gameId,
            maxPlayers: this.maxPlayers,
            name: this.name,
            avatar: this.avatar,
            character: this.character ?? undefined,
            organizer: this.organizer || this.isOrganizer(),
        });
    }

    private syncPartyContext(overrideLobbyId?: string): boolean {
        if (!this.character || !this.gameId || !this.name || !this.userId) {
            return false;
        }

        const partyId = overrideLobbyId || this.lobbyId;
        if (!partyId) {
            return false;
        }

        this.partyService.setContext({
            partyId,
            gameId: this.gameId,
            expectedPlayers: Math.max(this.players().length, this.minPlayersStarting),
            debugMode: false,
            waitingRoomMessages: this.buildWaitingRoomMessages(),
            player: this.partyService.buildSessionPlayer({
                userId: this.userId,
                name: this.name,
                avatar: this.avatar || this.character.avatar,
                character: this.character,
                isOrganizer: this.organizer || this.isOrganizer(),
            }),
        });
        return true;
    }

    private buildWaitingRoomMessages(): Message[] {
        return this.messages().map((message) => {
            const author = message.name?.trim() || message.userId || 'Inconnu';
            const time = formatTime(message.at);
            return {
                title: author,
                body: time ? `[${time}] ${message.message}` : message.message,
            };
        });
    }

    private appendMessage(message: ChatMessage): void {
        this.messages.update((messages) =>
            [...messages, message].sort((left, right) => new Date(left.at).getTime() - new Date(right.at).getTime()),
        );
    }

    private notifyAndGoHome(message: string): void {
        if (this.gameStarting) return;
        clearWaitingState(sessionStorage);
        this.partyService.clearParty();
        this.joinSocketService.cleanupSelections();
        this.notificationService.showError(message);
        void this.router.navigate([APP_ROUTE_LINKS.home]);
    }

    private createPlayerRemovedMessage(name: string, reason: string): ChatMessage {
        if (reason === LOBBY_REASONS.kickedByOrganizer) {
            return this.createSystemMessage(`${name} a été expulsé par l'organisateur`);
        }
        if (reason === LOBBY_REASONS.disconnected) {
            return this.createSystemMessage(`${name} a été déconnecté`);
        }
        if (reason === LOBBY_REASONS.left) {
            return this.createSystemMessage(`${name} a quitté la salle`);
        }
        return this.createSystemMessage(`${name} a été retiré de la salle`);
    }

    private createSystemMessage(message: string): ChatMessage {
        return {
            userId: SYSTEM_SENDER.id,
            name: SYSTEM_SENDER.name,
            message,
            at: new Date().toISOString(),
        };
    }

    private generateUserId(): string {
        return Math.random()
            .toString(this.encodingRadix)
            .slice(this.userIdStart, this.userIdStart + this.userIdLength);
    }

}
