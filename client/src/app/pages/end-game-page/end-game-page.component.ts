import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ChatBoxComponent } from '@app/components/chat-box/chat-box.component';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { ChatMessage } from '@app/services/lobby/lobby-client.types';
import { PartyService } from '@app/services/party/party.service';
import { PartyContext } from '@app/services/party/party.types';
import { NotificationService } from '@app/services/utils/notification.service';
import { EndGamePlayerSummary, EndGameStatistics, GameMode } from '@common/party';

const SECONDS_PER_MINUTE = 60;

interface PlayerStatistics {
    id: string;
    name: string;
    avatar: string;
    combats: number;
    victories: number;
    defeats: number;
    hpLost: number;
    hpDealt: number;
    tilesVisitedPercentage: number;
    abandoned: boolean;
}

interface GlobalStatistics {
    gameDuration: string;
    totalTurns: number;
    tilesVisitedPercentage: number;
    doorsManipulatedPercentage: number;
    sanctuariesUsedPercentage: number;
    flagHoldersCount: number;
    showDoorsStatistics: boolean;
    showSanctuariesStatistics: boolean;
    showFlagHoldersStatistics: boolean;
}

interface EndGameNavigationState {
    reason?: string;
    statistics?: EndGameStatistics;
    playerSummaries?: EndGamePlayerSummary[];
    chatMessages?: ChatMessage[];
    journalMessages?: ChatMessage[];
    abandonedPlayerIds?: string[];
    winnerName?: string | null;
    winnerAvatar?: string | null;
    gameMode?: GameMode | null;
    partyContext?: PartyContext | null;
}

@Component({
    selector: 'app-end-game-page',
    templateUrl: './end-game-page.component.html',
    styleUrls: ['./end-game-page.component.scss'],
    imports: [CommonModule, ChatBoxComponent],
})
export class EndGamePageComponent implements OnInit, OnDestroy {
    private readonly notificationService = inject(NotificationService);
    private readonly partyService = inject(PartyService);
    private readonly lobbyClient = inject(LobbyClientService);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);
    readonly routeLinks = APP_ROUTE_LINKS;

    private partyContext: PartyContext | null = null;

    readonly messages = signal<ChatMessage[]>([]);
    readonly journalMessages = signal<ChatMessage[]>([]);
    readonly currentUserName = signal<string>('Player');
    readonly canSendMessage = signal<boolean>(false);
    readonly maxMessageLength = 200;
    readonly title = signal('Fin de partie');
    readonly message = signal('La partie est terminee.');
    readonly winnerName = signal<string | undefined>(undefined);
    readonly winnerAvatar = signal<string | undefined>(undefined);

    readonly playerStatistics = signal<PlayerStatistics[]>([]);
    readonly globalStatistics = signal<GlobalStatistics>(this.createDefaultGlobalStatistics(null));

    private sortColumn = signal<keyof PlayerStatistics>('name');
    private sortDirection = signal<'asc' | 'desc'>('asc');

    readonly sortedPlayerStatistics = computed(() => {
        const stats = this.playerStatistics();
        const column = this.sortColumn();
        const direction = this.sortDirection();

        return [...stats].sort((a, b) => {
            let aValue = a[column];
            let bValue = b[column];

            if (typeof aValue === 'string' && typeof bValue === 'string') {
                aValue = aValue.toLowerCase();
                bValue = bValue.toLowerCase();
            }

            if (aValue < bValue) return direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return direction === 'asc' ? 1 : -1;
            return 0;
        });
    });

    ngOnInit(): void {
        const navigationState = window.history.state as EndGameNavigationState | null;
        let context = this.partyService.context();

        if (!context && navigationState?.partyContext) {
            context = navigationState.partyContext;
            this.partyService.setContext(context);
        }

        const gameMode = navigationState?.gameMode ?? context?.gameMode ?? null;
        this.globalStatistics.set(this.createDefaultGlobalStatistics(gameMode));

        this.applyNavigationMessage(navigationState);
        this.initializeStatisticsAndJournal(navigationState, context);

        if (!context) return this.initializeReadOnlyMode(navigationState);

        this.initializeConnectedMode(context, navigationState);
    }

    ngOnDestroy(): void {
        this.lobbyClient.disconnect();
    }

    onChatMessageSent(text: string): void {
        if (!this.canSendMessage() || text.length > this.maxMessageLength) {
            if (!this.canSendMessage()) {
                return;
            }
            this.notificationService.showError(`Le message doit contenir au maximum ${this.maxMessageLength} caracteres.`);
            return;
        }

        if (!this.partyContext) {
            this.notificationService.showError('Aucune partie liee trouvee.');
            return;
        }

        this.lobbyClient.sendChat(this.partyContext.partyId, this.partyContext.player.attributes.id, text);
    }

    sortBy(column: keyof PlayerStatistics): void {
        if (this.sortColumn() === column) {
            this.sortDirection.update((direction) => direction === 'asc' ? 'desc' : 'asc');
        } else {
            this.sortColumn.set(column);
            this.sortDirection.set('asc');
        }
    }

    isSelectedIcon(column: keyof PlayerStatistics): boolean {
        return this.sortColumn() === column;
    }

    getSortIcon(column: keyof PlayerStatistics): string {
        if (!this.isSelectedIcon(column)) return '';
        return this.sortDirection() === 'asc' ? '↑' : '↓';
    }

    returnToInitialView(): void {
        this.partyService.clearParty();
        void this.router.navigate([this.routeLinks.home]);
    }

    private subscribeToChat(): void {
        this.lobbyClient
            .onChat()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((message) => {
                this.messages.update((messages) => [...messages, message]);
            });
    }

    private applyNavigationMessage(navigationState: EndGameNavigationState | null): void {
        const reason = navigationState?.reason?.trim();
        if (reason) this.message.set(reason);
    }

    private initializeStatisticsAndJournal(navigationState: EndGameNavigationState | null, context: PartyContext | null): void {
        this.loadStatistics(
            navigationState?.statistics,
            navigationState?.playerSummaries,
            navigationState?.abandonedPlayerIds,
            navigationState?.gameMode ?? context?.gameMode ?? null,
        );
        this.journalMessages.set(this.sanitizeMessages(navigationState?.journalMessages));
    }

    private initializeReadOnlyMode(navigationState: EndGameNavigationState | null): void {
        this.currentUserName.set(navigationState?.winnerName?.trim() || 'Spectateur');
        this.messages.set(this.sanitizeMessages(navigationState?.chatMessages));
    }

    private initializeConnectedMode(context: PartyContext, navigationState: EndGameNavigationState | null): void {
        this.partyContext = context;
        this.currentUserName.set(context.player.attributes.name);
        this.winnerName.set(navigationState?.winnerName ?? undefined);
        this.winnerAvatar.set(navigationState?.winnerAvatar ?? undefined);

        this.canSendMessage.set(true);

        if (!this.lobbyClient.isConnected()) {
            this.lobbyClient.connect();
        }

        this.subscribeToChat();

        void this.lobbyClient.joinLobby(
            context.partyId,
            context.player.attributes.id,
            context.player.attributes.name,
            context.player.attributes.avatar,
        );

        const navigationMessages = this.sanitizeMessages(navigationState?.chatMessages);
        if (navigationMessages.length > 0) {
            this.messages.set(navigationMessages);
            return;
        }

        this.messages.set(this.lobbyClient.getStoredMessages(context.partyId));
    }

    private loadStatistics(
        statistics?: EndGameStatistics,
        summaries?: EndGamePlayerSummary[],
        abandonedPlayerIds?: string[],
        gameMode?: GameMode | null,
    ): void {
        if (!statistics && (!summaries || summaries.length === 0)) {
            this.playerStatistics.set([]);
            this.globalStatistics.set(this.createDefaultGlobalStatistics(gameMode ?? null));
            return;
        }

        if (!statistics && summaries) {
            const abandonedPlayers = new Set(abandonedPlayerIds ?? []);
            this.playerStatistics.set(
                summaries.map((player) => ({
                    id: player.id,
                    name: player.name,
                    avatar: player.avatar,
                    combats: 0,
                    victories: player.victories,
                    defeats: player.defeats,
                    hpLost: player.totalHealthLost,
                    hpDealt: player.totalHealthDealt,
                    tilesVisitedPercentage: player.visitedTilesPercentage,
                    abandoned: abandonedPlayers.has(player.id),
                })),
            );
            this.globalStatistics.set(this.createDefaultGlobalStatistics(gameMode ?? null));
            return;
        }

        if (!statistics) {
            return;
        }

        this.playerStatistics.set(
            statistics.players.map((player) => ({
                id: player.id,
                name: player.name,
                avatar: player.avatar,
                combats: player.combats,
                victories: player.victories,
                defeats: player.defeats,
                hpLost: player.hpLost,
                hpDealt: player.hpDealt,
                tilesVisitedPercentage: player.tilesVisitedPercentage,
                abandoned: player.abandoned,
            })),
        );

        const showFlagHoldersStatistics = statistics.global.flagHoldersApplicable ?? gameMode === GameMode.Ctf;

        this.globalStatistics.set({
            gameDuration: this.formatDuration(statistics.global.gameDurationSeconds),
            totalTurns: statistics.global.totalTurns,
            tilesVisitedPercentage: statistics.global.tilesVisitedPercentage,
            doorsManipulatedPercentage: statistics.global.doorsManipulatedPercentage,
            sanctuariesUsedPercentage: statistics.global.sanctuariesUsedPercentage,
            flagHoldersCount: statistics.global.flagHoldersCount,
            showDoorsStatistics: Boolean(statistics.global.doorsApplicable),
            showSanctuariesStatistics: Boolean(statistics.global.sanctuariesApplicable),
            showFlagHoldersStatistics,
        });
    }

    private createDefaultGlobalStatistics(gameMode: GameMode | null): GlobalStatistics {
        return {
            gameDuration: '00:00',
            totalTurns: 0,
            tilesVisitedPercentage: 0,
            doorsManipulatedPercentage: 0,
            sanctuariesUsedPercentage: 0,
            flagHoldersCount: 0,
            showDoorsStatistics: false,
            showSanctuariesStatistics: false,
            showFlagHoldersStatistics: gameMode === GameMode.Ctf,
        };
    }

    private formatDuration(totalSeconds: number): string {
        const safeSeconds = Math.max(0, Math.floor(totalSeconds));
        const totalMinutes = Math.floor(safeSeconds / SECONDS_PER_MINUTE).toString().padStart(2, '0');
        const seconds = (safeSeconds % SECONDS_PER_MINUTE).toString().padStart(2, '0');
        return `${totalMinutes}:${seconds}`;
    }

    private sanitizeMessages(messages: ChatMessage[] | undefined): ChatMessage[] {
        if (!Array.isArray(messages)) {
            return [];
        }

        return messages.filter((message) => !!message && typeof message.message === 'string');
    }
}
