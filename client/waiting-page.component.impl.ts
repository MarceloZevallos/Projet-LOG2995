import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ChatBoxComponent } from '@app/components/chat-box/chat-box.component';
import { DEFAULT_MAX_MESSAGE_LENGTH } from '@app/constants/chat.constants';
import { MIN_PLAYERS_STARTING } from '@app/constants/lobby.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import {
    clearWaitingState,
    getInitials,
    getMaxPlayersForGameSize,
    hasPersistedWaitingState,
    isWaitingStateComplete,
    parseOptionalNumber,
    readWaitingState,
    WaitingState,
} from '@app/pages/waiting-page/waiting-page.helpers';
import {
    appendMessage,
    createPlayerRemovedMessage,
    handleLobbyJoin,
    handleLocalJoin,
    leaveCurrentLobby,
    preloadWaitingAnimations,
    subscribeToLobbyEvents,
    syncPartyContext,
} from '@app/pages/waiting-page/waiting-page.runtime';
import { createWaitingPageRuntimeContext } from '@app/pages/waiting-page/waiting-page.runtime-context';
import {
    generateWaitingUserId,
    getVirtualPlayerBonusesLabel as getVirtualPlayerBonusesLabelFromState,
    isVirtualLobbyPlayer,
    resolveWaitingDisplayName,
    upsertLobbyPlayer,
    VIRTUAL_BONUS_LABELS,
    VIRTUAL_PROFILE_LABELS,
} from '@app/pages/waiting-page/waiting-page.utils';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { JoinSocketService } from '@app/services/join-socket/join-socket.service';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { ChatMessage, Lobby, LobbyPlayer } from '@app/services/lobby/lobby-client.types';
import { PartyService } from '@app/services/party/party.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { isUnloadShortcut } from '@app/utils/unload-shortcut.util';
import { Character } from '@common/character';
import { CTF_TEAM_COUNT, GameMode } from '@common/party';
import { VirtualPlayerProfile } from '@common/player';
import { environment } from '@environments/environment';

@Component({
    selector: 'app-waiting-page',
    templateUrl: './src/app/pages/waiting-page/waiting-page.component.html',
    styleUrls: ['./src/app/pages/waiting-page/waiting-page.component.scss'],
    standalone: true,
    imports: [CommonModule, ChatBoxComponent],
})
export class WaitingPageComponent implements OnInit, OnDestroy {
    private readonly destroyRef = inject(DestroyRef);
    private readonly animationPreloadService = inject(AnimationPreloadService);
    private readonly lobbyClient = inject(LobbyClientService);
    private readonly notificationService = inject(NotificationService);
    private readonly partyService = inject(PartyService);
    private readonly router = inject(Router);
    private readonly joinSocketService = inject(JoinSocketService);
    private readonly leaveLobbyOnUnloadUrl = `${environment.serverUrl}/lobbies/leave`;

    readonly lobby = signal<Lobby | null>(null);
    readonly players = signal<LobbyPlayer[]>([]);
    readonly messages = signal<ChatMessage[]>([]);
    readonly waitingState = signal<WaitingState | null>(null);
    readonly selectedVirtualProfile = signal<VirtualPlayerProfile>('aggressive');

    readonly getInitials = getInitials;
    readonly virtualProfileLabels = VIRTUAL_PROFILE_LABELS;
    readonly virtualBonusLabels = VIRTUAL_BONUS_LABELS;

    lobbyId = '';
    name = '';
    avatar = '';


    readonly minPlayersStarting = MIN_PLAYERS_STARTING;
    readonly userIdSuffixLength = 4;
    readonly userMessageMaxLength = DEFAULT_MAX_MESSAGE_LENGTH;

    gameId = '';
    gameMode?: GameMode;
    gameSize?: number;
    maxPlayers?: number;
    character?: Character;
    organizer = false;
    gameStarting = false;
    hasDispatchedLobbyExit = false;
    userId = '';

    ngOnInit(): void {
        const context = this.resolveInitialContext();
        if (!hasPersistedWaitingState(sessionStorage) || !isWaitingStateComplete(context)) {
            clearWaitingState(sessionStorage);
            this.partyService.clearParty();
            void this.router.navigate([APP_ROUTE_LINKS.home], { replaceUrl: true });
            return;
        }

        this.waitingState.set(context);
        this.gameId = context.gameId || '';
        this.gameMode = context.gameMode ?? GameMode.Classic;
        this.gameSize = parseOptionalNumber(context.gameSize);
        this.maxPlayers = getMaxPlayersForGameSize(this.gameSize) ?? parseOptionalNumber(context.maxPlayers);
        this.character = context.character ?? undefined;
        this.organizer = this.readBoolean(context.organizer);
        this.userId = context.userId || generateWaitingUserId();
        void preloadWaitingAnimations(this.animationPreloadService, context.avatar, context.character?.avatar);

        this.lobbyClient.connect();
        subscribeToLobbyEvents(this.createRuntimeContext(), createPlayerRemovedMessage);

        if (context.lobbyId) {
            handleLobbyJoin(this.createRuntimeContext(), {
                avatar: context.avatar,
                ensureCurrentPlayer: (name, avatar, isOrganizer) => this.ensureCurrentPlayer(name, avatar, isOrganizer),
                lobbyId: context.lobbyId,
                name: context.name,
                organizer: this.organizer,
                resolveWaitingDisplayName,
                userIdSuffixLength: this.userIdSuffixLength,
            });
            return;
        }

        if (context.name) {
            handleLocalJoin(
                this.createRuntimeContext(),
                context.name,
                context.avatar,
                (name, avatar, isOrganizer) => this.ensureCurrentPlayer(name, avatar, isOrganizer),
            );
            return;
        }

        void this.router.navigate([APP_ROUTE_LINKS.home]);
    }

    ngOnDestroy(): void {
        if (this.gameStarting) return;
        this.lobbyClient.disconnect();
        clearWaitingState(sessionStorage);
    }

    @HostListener('window:pagehide')
    handlePageHide(): void {
        leaveCurrentLobby(this.createRuntimeContext(), true);
    }

    @HostListener('window:beforeunload')
    handleBeforeUnload(): void {
        leaveCurrentLobby(this.createRuntimeContext(), true);
    }

    @HostListener('window:keydown', ['$event'])
    handleUnloadShortcut(event: KeyboardEvent): void {
        if (!isUnloadShortcut(event, true)) return;
        leaveCurrentLobby(this.createRuntimeContext(), true);
    }

    leaveLobby(): void {
        leaveCurrentLobby(this.createRuntimeContext(), false);
        this.joinSocketService.cleanupSelections();
        void this.router.navigate([APP_ROUTE_LINKS.home]);
    }

    canChat(): boolean {
        return this.players().some((player) => player.userId === this.userId);
    }

    onChatMessageSent(text: string): void {
        this.handleChatMessageSent(text);
    }

    isOrganizer(): boolean {
        return this.players().some((player) => player.userId === this.userId && player.isOrganizer);
    }

    isLobbyAtCapacity(): boolean {
        const currentLobby = this.lobby();
        return !!currentLobby && this.players().length >= currentLobby.maxPlayers;
    }

    isLobbyLocked(): boolean {
        const currentLobby = this.lobby();
        return !!currentLobby && (currentLobby.locked || this.isLobbyAtCapacity());
    }

    isLobbyFull(): boolean {
        return this.isLobbyAtCapacity();
    }

    kick(userId: string): void {
        if (this.lobbyId) {
            this.lobbyClient.kickPlayer(this.lobbyId, userId);
            return;
        }

        const removedPlayer = this.players().find((player) => player.userId === userId);
        this.players.update((players) => players.filter((player) => player.userId !== userId));
        appendMessage(this.createRuntimeContext(), {
            userId: 'system',
            name: 'System',
            message: `${removedPlayer?.name || 'Un joueur'} a ete expulse`,
            at: new Date().toISOString(),
        });
    }

    lock(): void {
        if (this.lobbyId) {
            this.lobbyClient.lockLobby(this.lobbyId);
        }
    }

    unlock(): void {
        if (this.lobbyId) {
            this.lobbyClient.unlockLobby(this.lobbyId);
        }
    }

    toggleLobbyLock(event: Event): void {
        const checked = (event.target as HTMLInputElement | null)?.checked ?? false;
        if (checked) {
            this.lock();
            return;
        }

        this.unlock();
    }

    addVirtualPlayer(profile: VirtualPlayerProfile = this.selectedVirtualProfile()): void {
        if (!this.lobbyId || !this.isOrganizer() || this.isLobbyFull()) return;
        this.lobbyClient.addVirtualPlayer(this.lobbyId, profile).then((response) => {
            if (response?.status === 'error') {
                this.notificationService.showError(response.message || 'Impossible de generer un joueur virtuel');
            }
        });
    }

    toggleVPProfile(): void {
        if (!this.isOrganizer()) return;
        const newProfile = this.selectedVirtualProfile() === 'aggressive' ? 'defensive' : 'aggressive';
        this.selectedVirtualProfile.set(newProfile);
    }

    isAgressiveVP(): boolean {
        return this.selectedVirtualProfile() === 'aggressive';
    }

    isVirtualPlayer(player: LobbyPlayer): boolean {
        return isVirtualLobbyPlayer(player);
    }

    getVirtualPlayerBonusesLabel(player: LobbyPlayer): string {
        return getVirtualPlayerBonusesLabelFromState(player, this.virtualBonusLabels);
    }

    canStart(): boolean {
        const playerCount = this.players().length;
        if (playerCount < this.minPlayersStarting) return false;
        if (this.gameMode === GameMode.Ctf) return playerCount % CTF_TEAM_COUNT === 0;
        return true;
    }

    getGameModeLabel(): string {
        return this.gameMode === GameMode.Ctf ? 'Capture the Flag' : 'Classique';
    }

    isCtfMode(): boolean {
        return this.gameMode === GameMode.Ctf;
    }

    getStartStatusMessage(): string {
        const playerCount = this.players().length;
        if (playerCount < this.minPlayersStarting) {
            return `Minimum ${this.minPlayersStarting} joueurs pour demarrer.`;
        }
        if (this.isCtfMode() && playerCount % CTF_TEAM_COUNT !== 0) {
            return 'Le mode CTF exige un nombre pair de joueurs.';
        }
        return 'La partie peut etre demarree.';
    }

    start(): void {
        if (!this.lobbyId) return;
        syncPartyContext(this.createRuntimeContext(), this.lobbyId);
        this.lobbyClient.startGame(this.lobbyId);
    }

    private resolveInitialContext(): WaitingState {
        return readWaitingState(window.history.state || {}, sessionStorage);
    }

    private readBoolean(value: unknown): boolean {
        if (typeof value === 'boolean') {
            return value;
        }
        return value === 'true';
    }

    private handleChatMessageSent(text: string): void {
        if (!this.canChat() || !text) return;
        if (text.length > this.userMessageMaxLength) {
            this.notificationService.showError(`Le message doit contenir au maximum ${this.userMessageMaxLength} caracteres.`);
            return;
        }

        if (!this.lobbyId) {
            const localPlayer = this.players().find((player) => player.userId === this.userId);
            this.lobbyClient.appendLocalMessage(undefined, {
                userId: this.userId,
                name: localPlayer?.name || this.name || 'Moi',
                message: text,
                at: new Date().toISOString(),
            });
            return;
        }

        this.lobbyClient.sendChat(this.lobbyId, this.userId, text);
    }

    private ensureCurrentPlayer(name: string, avatar: string, isOrganizer: boolean): void {
        upsertLobbyPlayer(this.players, {
            socketId: '',
            userId: this.userId,
            name,
            avatar,
            isOrganizer,
        } satisfies LobbyPlayer);
    }

    private createRuntimeContext() {
        return createWaitingPageRuntimeContext(this, {
            animationPreloadService: this.animationPreloadService,
            destroyRef: this.destroyRef,
            joinSocketService: this.joinSocketService,
            leaveLobbyOnUnloadUrl: this.leaveLobbyOnUnloadUrl,
            lobby: this.lobby,
            lobbyClient: this.lobbyClient,
            messages: this.messages,
            minPlayersStarting: this.minPlayersStarting,
            notificationService: this.notificationService,
            partyService: this.partyService,
            players: this.players,
            router: this.router,
        });
    }
}
