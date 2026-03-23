/* eslint-disable max-lines */
import { Component, computed, DestroyRef, HostListener, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Cell, CellClickEvent } from '@app/classes/cell';
import { ChatBoxComponent } from '@app/components/chat-box/chat-box.component';
import { CombatPanelComponent } from '@app/components/combat-panel/combat-panel';
import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { ToastComponent } from '@app/components/toast/toast.component';
import { WALL } from '@app/constants/board-mapping.constants';
import { KeyboardKey } from '@app/constants/editor.constants';
import { DiceOption } from '@app/constants/game-creation-page.constants';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import { Board } from '@app/interfaces/board';
import {
    buildOrderedPlayers,
    canPlayersFight,
    cellToGridCoord,
    collectSnapshotMessages,
    countConnectedPlayers,
    findPlayerAtCell,
    loadGameBoard,
    MAX_MESSAGE_HISTORY,
    renderSnapshotOnBoard,
    serializeBoardGrid,
    waitForSnapshot,
} from '@app/pages/game-page/game-page.helpers';
import { BoardConfigService } from '@app/services/board/board-config.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { SelectorService } from '@app/services/editor/selector.service';
import { Direction, MovementService } from '@app/services/game/movement.service';
import { ChatMessage, LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { PartyContext, PartyService } from '@app/services/party/party.service';
import {
    ExecuteAttackPayload,
    GameEndedPayload,
    GameSocketService,
    MovePlayerPayload,
} from '@app/services/socket/game-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { generateUserId } from '@app/utils';
import { GridCoord } from '@common/game';
import { Message } from '@common/message';
import {
    CombatFeedback,
    CombatPosture,
    CombatRoundPlayerResult,
    CombatState,
    PartyId,
    PartyPlayer,
    PartySnapshot,
    PlayerId,
    SessionState,
    TurnPhase,
    TurnState,
} from '@common/party';


const LEGACY_LOCAL_GAME_ID = '698d4f5bf9fd8b6f2bdf9788';
const LEGACY_LOCAL_PARTY_ID = 'Party-1';
const COMBAT_NOTIFICATION_DURATION_MS = 3000;
const CRITICAL_COUNTDOWN_THRESHOLD_SECONDS = 5;
const ASSET_PRELOAD_TIMEOUT_MS = 10000;

interface CombatNotification {
    feedbackId: number;
    title: string;
    message: string;
}

@Component({
    selector: 'app-game-page',
    imports: [EditorGridComponent, ToastComponent, ChatBoxComponent, CombatPanelComponent],
    templateUrl: './game-page.component.html',
    styleUrl: './game-page.component.scss',
})
export class GamePageComponent implements OnInit, OnDestroy {
    private readonly boardConfigService = inject(BoardConfigService);
    private readonly partyService = inject(PartyService);
    private readonly editBoardService = inject(EditBoardService);
    private readonly selectorService = inject(SelectorService);
    private readonly movementService = inject(MovementService);
    private readonly gameSocketService = inject(GameSocketService);
    private readonly notificationService = inject(NotificationService);
    private readonly router = inject(Router);
    private readonly activatedRoute = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);
    private readonly lobbyClient = inject(LobbyClientService);

    @ViewChild(EditorGridComponent) private readonly editorGrid!: EditorGridComponent;

    private readonly adjacentDistance = 1;

    private readonly partyId = signal<PartyId | null>(null);
    private readonly playerId = signal<PlayerId | null>(null);
    private readonly gameId = signal<string>('');
    private readonly expectedPlayers = signal(0);
    private readonly spawnPoints = signal<GridCoord[]>([]);
    private readonly targetId = signal<PlayerId | null>(null);

    private hasCreatedSession = false;
    private hasJoinedSession = false;
    private hasRequestedStart = false;
    private redirected = false;
    private combatNotificationTimeout: ReturnType<typeof setTimeout> | null = null;
    private hasCompletedInitialAssetLoad = false;
    private readonly preloadedAssetPromises = new Map<string, Promise<void>>();

    readonly board = signal<Board>(this.boardConfigService.createBoard());
    readonly snapshot = signal<PartySnapshot | null>(null);
    readonly player = signal<PartyPlayer | undefined>(undefined);
    readonly activePlayer = signal<PartyPlayer | undefined>(undefined);
    readonly messages = signal<ChatMessage[]>([]);
    readonly actionPrimed = signal(false);
    readonly debugMode = signal(false);
    readonly gameEndReason = signal<string | null>(null);
    readonly combatNotification = signal<CombatNotification | null>(null);
    readonly isAssetLoading = signal(true);
    readonly loadingMessage = signal('Chargement de la carte...');
    readonly resolvingCombat = signal<CombatState | null>(null);
    readonly resolvingCombatOpponent = signal<PartyPlayer | undefined>(undefined);
    readonly resolvingCombatPlayerRound = signal<CombatRoundPlayerResult | undefined>(undefined);
    readonly resolvingCombatOpponentRound = signal<CombatRoundPlayerResult | undefined>(undefined);

    readonly isOrganizer = computed(() => this.player()?.attributes.isOrganizer ?? false);

    readonly userMessageMaxLength = 200;

    readonly orderedPlayers = computed(() => {
        return buildOrderedPlayers(this.snapshot());
    });

    readonly connectedPlayersCount = computed(() => countConnectedPlayers(this.snapshot()));

    readonly combat = computed<CombatState | undefined>(() => this.snapshot()?.combat);

    readonly isCombatActive = computed(() => this.snapshot()?.turn.phase === TurnPhase.Combat && !!this.combat());

    readonly isCombatParticipant = computed(() => this.isCombatPlayerId(this.playerId()));

    readonly displayedCombat = computed<CombatState | undefined>(() => this.combat() ?? this.resolvingCombat() ?? undefined);

    readonly shouldShowCombatUi = computed(() => (this.isCombatActive() && this.isCombatParticipant()) || !!this.resolvingCombat());

    readonly combatOpponent = computed(() => {
        const combat = this.combat();
        const playerId = this.playerId();
        const snapshot = this.snapshot();
        if (!combat || !playerId || !snapshot) return this.resolvingCombatOpponent();

        const opponentId = combat.p1Id === playerId ? combat.p2Id : combat.p2Id === playerId ? combat.p1Id : null;
        if (!opponentId) return this.resolvingCombatOpponent();
        return snapshot.players.find((player) => player.attributes.id === opponentId) ?? this.resolvingCombatOpponent();
    });

    readonly selectedCombatPosture = computed(() => {
        const combat = this.displayedCombat();
        const playerId = this.playerId();
        if (!combat || !playerId) return CombatPosture.None;

        if (combat.p1Id === playerId) return combat.posture.p1;
        if (combat.p2Id === playerId) return combat.posture.p2;
        return CombatPosture.None;
    });

    readonly hasSubmittedCombatChoice = computed(() => {
        const combat = this.displayedCombat();
        const playerId = this.playerId();
        if (!combat || !playerId) return false;

        if (combat.p1Id === playerId) return combat.choices.p1Submitted;
        if (combat.p2Id === playerId) return combat.choices.p2Submitted;
        return false;
    });

    readonly canChooseCombatPosture = computed(() => {
        const combat = this.displayedCombat();
        return this.shouldShowCombatUi() && !this.resolvingCombat() && !this.hasSubmittedCombatChoice() && !combat?.result;
    });

    readonly combatRoundPlayer = computed<CombatRoundPlayerResult | undefined>(() => {
        const combat = this.combat();
        const playerId = this.playerId();
        if (!combat?.lastRound || !playerId) return this.resolvingCombatPlayerRound();

        if (combat.lastRound.p1.playerId === playerId) return combat.lastRound.p1;
        if (combat.lastRound.p2.playerId === playerId) return combat.lastRound.p2;
        return this.resolvingCombatPlayerRound();
    });

    readonly combatRoundOpponent = computed<CombatRoundPlayerResult | undefined>(() => {
        const combat = this.combat();
        const playerId = this.playerId();
        if (!combat?.lastRound || !playerId) return this.resolvingCombatOpponentRound();

        if (combat.lastRound.p1.playerId === playerId) return combat.lastRound.p2;
        if (combat.lastRound.p2.playerId === playerId) return combat.lastRound.p1;
        return this.resolvingCombatOpponentRound();
    });

    readonly countdownLabel = computed(() => {
        const snapshot = this.snapshot();
        if (!snapshot) return '--';
        if (snapshot.turn.phase === TurnPhase.Combat && snapshot.combat) {
            if (!this.isCombatParticipant()) return '--';
            return `${snapshot.combat.remainingSeconds}s`;
        }
        if (snapshot.turn.phase === TurnPhase.Turn) {
            return `${snapshot.turn.turnRemainingSeconds}s`;
        }
        if (snapshot.turn.phase === TurnPhase.PreTurn) {
            return `${snapshot.turn.preTurnRemainingSeconds}s`;
        }
        return '--';
    });

    readonly isCountdownCritical = computed(() => {
        const snapshot = this.snapshot();
        if (!snapshot) return false;

        if (snapshot.turn.phase === TurnPhase.Combat && snapshot.combat) {
            return this.isCombatParticipant()
                && snapshot.combat.remainingSeconds <= CRITICAL_COUNTDOWN_THRESHOLD_SECONDS
                && snapshot.combat.remainingSeconds > 0;
        }

        if (snapshot.turn.phase === TurnPhase.Turn) {
            return snapshot.turn.turnRemainingSeconds <= CRITICAL_COUNTDOWN_THRESHOLD_SECONDS && snapshot.turn.turnRemainingSeconds > 0;
        }

        if (snapshot.turn.phase === TurnPhase.PreTurn) {
            return snapshot.turn.preTurnRemainingSeconds <= CRITICAL_COUNTDOWN_THRESHOLD_SECONDS
                && snapshot.turn.preTurnRemainingSeconds > 0;
        }

        return false;
    });

    readonly countdownPrefix = computed(() => {
        const snapshot = this.snapshot();
        if (!snapshot || !snapshot.turn) return 'En attente';
        if (snapshot.turn.phase === TurnPhase.Combat) return this.isCombatParticipant() ? 'Combat' : 'En attente';
        if (snapshot.turn.phase === TurnPhase.Turn) return 'Tour';
        if (snapshot.turn.phase === TurnPhase.PreTurn) return 'Transition';
        return 'Termine';
    });

    async ngOnInit(): Promise<void> {
        const context = this.resolveInitialContext();

        if (!context) {
            this.notificationService.showError('Contexte de partie introuvable.');
            await this.navigateHome();
            return;
        }
        this.partyId.set(context.partyId);
        this.playerId.set(context.player.attributes.id);
        this.gameId.set(context.gameId);
        this.expectedPlayers.set(context.expectedPlayers);
        this.player.set(context.player);
        this.debugMode.set(context.debugMode);
        this.messages.set(this.convertWaitingRoomMessages(context.waitingRoomMessages ?? []));

        this.lobbyClient.connect();
        this.subscribeToSocketEvents();

        if (context.partyId) {

            if (this.isOrganizer()) {

                await this.lobbyClient.createLobby({
                    lobbyId: context.partyId,
                    userId: context.player.attributes.id,
                    name: context.player.attributes.name,
                    avatar: context.player.attributes.avatar,
                    maxPlayers: context.expectedPlayers,
                    gameId: context.gameId,
                });
            } else {

                await this.lobbyClient.joinLobby(
                    context.partyId,
                    context.player.attributes.id,
                    context.player.attributes.name,
                    context.player.attributes.avatar,
                );
            }

        }

        await this.bootstrapSession(context);
    }

    ngOnDestroy(): void {
        this.clearCombatNotificationTimeout();
        this.lobbyClient.disconnect();
        this.leaveCurrentSession(false);
    }

    private resolveInitialContext(): PartyContext | null {
        const existingContext = this.partyService.context();
        if (existingContext) {
            return existingContext;
        }

        const legacyCreate = this.activatedRoute.snapshot.queryParamMap.get('create') === 'true';
        if (!legacyCreate) {
            return null;
        }

        const gameId = this.activatedRoute.snapshot.queryParamMap.get('gameId') || LEGACY_LOCAL_GAME_ID;
        const context: PartyContext = {
            partyId: LEGACY_LOCAL_PARTY_ID,
            gameId,
            expectedPlayers: 1,
            debugMode: false,
            player: this.partyService.buildSessionPlayer({
                userId: generateUserId(),
                name: 'Athena',
                avatar: 'assets/avatars/Athena.png',
                character: {
                    name: 'Athena',
                    avatar: 'assets/avatars/Athena.png',
                    health: 100,
                    speed: 5,
                    attack: {
                        base: 15,
                        dice: DiceOption.D6,
                    },
                    defense: {
                        base: 10,
                        dice: DiceOption.D4,
                    },
                },
                isOrganizer: true,
            }),
        };
        this.partyService.setContext(context);
        return context;
    }

    @HostListener('window:pagehide')
    handlePageHide(): void {
        this.leaveCurrentSession(false);
    }

    @HostListener('window:keyup', ['$event'])
    handleKeyboard(event: KeyboardEvent): void {
        if (!this.isPlayerTurn()) return;

        let direction: Direction | null = null;
        switch (event.key.toLowerCase()) {
            case KeyboardKey.W:
                direction = Direction.Up;
                break;
            case KeyboardKey.S:
                direction = Direction.Down;
                break;
            case KeyboardKey.A:
                direction = Direction.Left;
                break;
            case KeyboardKey.D:
                direction = Direction.Right;
                break;
        }

        if (!direction) return;

        const targetCell = this.getCellInDirection(direction);
        if (targetCell) {
            this.movePlayer(targetCell);
        }
    }

    @HostListener('window:keydown', ['$event'])
    handleDebugShortcut(event: KeyboardEvent): void {
        if (event.key.toLowerCase() !== KeyboardKey.M || !this.isOrganizer()) return;

        event.preventDefault();
        const nextMode = !this.debugMode();
        this.debugMode.set(nextMode);
        this.partyService.updateDebugMode(nextMode);
        this.appendSystemMessage(nextMode ? 'Mode debug active.' : 'Mode debug desactive.');
        if (nextMode && this.isPlayerTurn()) {
            this.notificationService.showSuccess("Mode debug actif: clic droit sur une case pour s'y téléporter.");
        }
        const partyId = this.partyId();
        const playerId = this.playerId();
        if (partyId && playerId) {
            this.gameSocketService.toggleDebugMode(partyId, playerId);
        }
    }

    isPlayerTurn(): boolean {
        const player = this.player();
        const activePlayer = this.activePlayer();
        return !!player && !!activePlayer
            && player.attributes.id === activePlayer.attributes.id
            && this.snapshot()?.turn.phase === TurnPhase.Turn;
    }

    canChat(): boolean {
        const snapshot = this.snapshot();
        if (!snapshot) return false;
        return snapshot?.players.some((player) => player.attributes.id === this.player()?.attributes.id);
    }


    prepareAction(): void {
        if (!this.isPlayerTurn()) return;

        const nextState = !this.actionPrimed();
        this.actionPrimed.set(nextState);
        this.appendSystemMessage(nextState ? 'Mode action arme. Cliquez une cible adjacente.' : 'Mode action annule.');
    }

    endTurn(): void {
        const partyId = this.partyId();
        if (!partyId) return;
        if (this.debugMode() && this.isOrganizer()) {
            const playerId = this.activePlayer()?.attributes.id ?? '';
            if (!playerId) return;
            this.actionPrimed.set(false);
            this.gameSocketService.endTurn({ partyId, playerId });
        } else {
            const playerId = this.playerId();
            if (!partyId || !playerId) return;

            this.actionPrimed.set(false);
            this.gameSocketService.endTurn({ partyId, playerId });
        }
    }

    abandon(): void {
        if (this.debugMode() && this.isOrganizer()) {
            this.debugMode.set(false);
        }
        this.leaveCurrentSession(true);
    }

    onCellClick(eventData: CellClickEvent): void {
        if (!this.actionPrimed() || !this.isPlayerTurn()) return;

        const target = this.getPlayerAtCell(eventData.cell);
        const player = this.player();
        if (!player || !target || !canPlayersFight(player, target, this.adjacentDistance)) {
            this.appendSystemMessage('Cible invalide pour l\'action.');
            return;
        }

        this.targetId.set(target.attributes.id);
        this.actionPrimed.set(false);
        this.attack();
    }

    onCellRightClick(eventData: CellClickEvent): void {
        if (!this.debugMode()) {
            const cell = eventData.cell;
            const playerOnCell = this.getPlayerAtCell(cell);
            this.editorGrid.showTooltip(cell, eventData.event, playerOnCell);
        } else {
            if (this.isPlayerTurn()) {
                const cell = eventData.cell;
                if (!this.isFreeDebugDestination(cell)) return;
                const isTeleporting = true;
                this.movePlayer(cell, isTeleporting);
            }
        }
    }

    onChatMessageSent(text: string): void {
        this.handleChatMessageSent(text);
    }

    chooseCombatPosture(posture: CombatPosture): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        if (!partyId || !playerId || !this.canChooseCombatPosture()) return;

        this.gameSocketService.chooseCombatPosture({ partyId, playerId, posture });
    }

    private attack(): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        const targetId = this.targetId();
        if (!partyId || !playerId || !targetId) return;

        const payload: ExecuteAttackPayload = {
            partyId,
            attackerId: playerId,
            targetId,
        };
        this.gameSocketService.executeAttack(payload);
        this.appendSystemMessage('Vous avez lancé une attaque.');
    }


    private async bootstrapSession(context: PartyContext): Promise<void> {
        if (context.gameId) {
            this.loadingMessage.set('Chargement de la carte...');
            const boardLoaded = await this.loadBoard(context.gameId);

            if (!boardLoaded) {
                await this.navigateHome();
                return;
            }

            this.loadingMessage.set('Preparation du plateau...');
            await this.preloadAssets(this.collectBoardAssetPaths());
        }
        if (context.player.attributes.isOrganizer) {
            await this.bootstrapOrganizer(context);
            return;
        }
        await this.bootstrapGuest(context);
    }

    private async bootstrapOrganizer(context: PartyContext): Promise<void> {
        const existingSnapshot = await this.gameSocketService.getSnapshot(context.partyId);
        if (existingSnapshot) {
            await this.handleSessionUpdated(existingSnapshot);
            return;
        }
        if (this.hasCreatedSession) return;

        const spawnPoints = this.spawnPoints();
        if (!spawnPoints.length) {
            this.notificationService.showError('Aucun point d\'apparition disponible pour cette carte.');
            await this.navigateHome();
            return;
        }
        this.hasCreatedSession = true;
        this.gameSocketService.createSession({
            partyId: context.partyId,
            gameId: context.gameId,
            host: context.player,
            spawnPoints,
            grid: serializeBoardGrid(this.board()),
        });
    }

    private async bootstrapGuest(context: PartyContext): Promise<void> {
        const snapshot = await waitForSnapshot(this.gameSocketService, context.partyId);
        if (!snapshot) {
            this.notificationService.showError('Impossible de rejoindre la partie.');
            await this.navigateHome();
            return;
        }

        if (!this.gameId() && snapshot.gameId) {
            this.gameId.set(snapshot.gameId);
            this.partyService.updateGameId(snapshot.gameId);
            const boardLoaded = await this.loadBoard(snapshot.gameId);
            if (!boardLoaded) {
                await this.navigateHome();
                return;
            }
        }

        await this.handleSessionUpdated(snapshot);

        if (snapshot.players.some((player) => player.attributes.id === context.player.attributes.id) || this.hasJoinedSession) {
            return;
        }

        this.hasJoinedSession = true;
        this.gameSocketService.joinSession({
            partyId: context.partyId,
            player: context.player,
        });
    }

    private subscribeToSocketEvents(): void {
        this.gameSocketService
            .onSessionUpdated()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((snapshot) => {
                void this.handleSessionUpdated(snapshot);
            });

        this.gameSocketService
            .onTimerTick()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((turn) => {
                this.handleTimerTick(turn);
            });

        this.gameSocketService
            .onGameEnded()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((payload) => {
                this.handleGameEnded(payload);
            });

        this.gameSocketService
            .onSessionClosed()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                this.appendSystemMessage('La session de jeu est fermée.');
                void this.navigateHome();
            });

        this.lobbyClient
            .onChat()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((message) => {
                this.messages.update((messages) => [...messages, message]);
            });

    }

    private async handleSessionUpdated(snapshot: PartySnapshot): Promise<void> {
        const previousSnapshot = this.snapshot();
        this.snapshot.set(snapshot);
        this.updateResolvingCombat(previousSnapshot, snapshot);

        if (snapshot.gameId && snapshot.gameId !== this.gameId()) {
            this.gameId.set(snapshot.gameId);
            this.partyService.updateGameId(snapshot.gameId);
            const boardLoaded = await this.loadBoard(snapshot.gameId);
            if (!boardLoaded) return;
        }
        const currentPlayer = snapshot.players.find((player) => player.attributes.id === this.playerId());
        this.player.set(currentPlayer);
        this.handleCombatFeedback(previousSnapshot, snapshot);

        const previousDebug = this.debugMode();
        this.debugMode.set(snapshot.debugMode);
        const activePlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        this.activePlayer.set(snapshot.players.find((player) => player.attributes.id === activePlayerId));
        if (snapshot.turn.phase !== TurnPhase.Turn || activePlayerId !== this.playerId()) {
            this.actionPrimed.set(false);
        }

        if (snapshot.debugMode !== previousDebug) {
            this.appendSystemMessage(snapshot.debugMode ? 'Mode debug active.' : 'Mode debug desactive.');
            if (this.isPlayerTurn() && this.debugMode()) {
                this.notificationService.showSuccess("Mode debug actif: clic droit sur une case pour s'y téléporter.");
            }

        }

        await this.syncRenderableAssets(snapshot);
        renderSnapshotOnBoard(this.board(), snapshot, this.spawnPoints());
        this.board.update((board) => board);
        if (currentPlayer) this.updateReachableTiles(currentPlayer);
        await this.completeInitialAssetLoadAfterRender();
        this.maybeStartSession(snapshot);
        for (const message of collectSnapshotMessages(previousSnapshot, snapshot, this.playerId())) {
            this.appendSystemMessage(message);
        }
    }

    private handleTimerTick(turn: TurnState): void {
        const snapshot = this.snapshot();
        if (!snapshot) return;

        this.snapshot.set({ ...snapshot, turn });
        const activePlayerId = turn.order[turn.currentIndex];

        let activePlayerHasChanged = false;
        if (activePlayerId !== this.activePlayer()?.attributes.id)
            activePlayerHasChanged = true;

        this.activePlayer.set(snapshot.players.find((player) => player.attributes.id === activePlayerId));
        if (turn.phase !== TurnPhase.Turn || activePlayerId !== this.playerId()) {
            this.actionPrimed.set(false);
        }
        if (activePlayerHasChanged)
            this.appendSystemMessage('Tour de ' + this.activePlayer()?.attributes.name + '.');
        const currentPlayer = this.player();
        if (currentPlayer) this.updateReachableTiles(currentPlayer);
    }

    private handleGameEnded(payload: GameEndedPayload): void {
        this.gameEndReason.set(payload.reason);
        this.appendSystemMessage(payload.reason);
        this.notificationService.showSuccess(payload.reason, payload.redirectInMs);
        setTimeout(() => {
            void this.navigateHome();
        }, payload.redirectInMs);
    }

    private handleChatMessageSent(text: string): void {
        if (!this.canChat() || !text) return;
        if (text.length > this.userMessageMaxLength) {
            this.notificationService.showError(
                `Le message doit contenir au maximum ${this.userMessageMaxLength} caractères.`,
            );
            return;
        }
        const lobbyId = this.partyService.partyId();
        const playerId = this.player()?.attributes.id;
        if (!lobbyId || !playerId) {
            const localPlayer = this.snapshot()?.players.find((player) => player.attributes.id === this.player()?.attributes.id);
            const message: ChatMessage = {
                userId: localPlayer?.attributes.id || 'id',
                name: localPlayer?.attributes.name || 'Moi',
                message: text,
                at: new Date().toISOString(),
            };
            this.lobbyClient.appendLocalMessage(undefined, message);
            return;
        }
        this.lobbyClient.sendChat(lobbyId, playerId, text);
    }

    private convertWaitingRoomMessages(legacyMessages: Message[]): ChatMessage[] {
        return legacyMessages.map((legacyMessage, index) => this.toChatMessage(legacyMessage, index));
    }

    private toChatMessage(legacyMessage: Message, index: number): ChatMessage {
        const trimmedTitle = legacyMessage.title?.trim() || 'Inconnu';
        const body = legacyMessage.body?.trim() || '';
        const legacyPrefix = body.match(/^\[(\d{2}):(\d{2}):(\d{2})\]\s*(.*)$/);
        if (!legacyPrefix) {
            return {
                userId: `legacy-${index}`,
                name: trimmedTitle,
                message: body,
                at: new Date().toISOString(),
            };
        }

        const [, hours, minutes, seconds, content] = legacyPrefix;
        const timestamp = new Date();
        timestamp.setHours(Number(hours), Number(minutes), Number(seconds), 0);
        return {
            userId: `legacy-${index}`,
            name: trimmedTitle,
            message: content || body,
            at: timestamp.toISOString(),
        };
    }

    private maybeStartSession(snapshot: PartySnapshot): void {
        const player = this.player();
        const connectedPlayers = snapshot.players.filter((currentPlayer) => !currentPlayer.state.abandoned);
        if (!player?.attributes.isOrganizer
            || this.hasRequestedStart
            || snapshot.state !== SessionState.Waiting
            || connectedPlayers.length < Math.max(2, this.expectedPlayers())) {
            return;
        }

        const partyId = this.partyId();
        if (!partyId) return;

        this.hasRequestedStart = true;
        this.gameSocketService.startSession(partyId);
    }

    private async loadBoard(gameId: string): Promise<boolean> {
        return loadGameBoard(
            gameId,
            {
                editBoardService: this.editBoardService,
                selectorService: this.selectorService,
                notificationService: this.notificationService,
            },
            {
                boardSignal: this.board,
                spawnPointsSignal: this.spawnPoints,
            },
        );
    }

    private updateReachableTiles(player: PartyPlayer): void {
        if (!this.isPlayerTurn()) {
            this.hideAllReachableTiles();
            return;
        }

        if (this.debugMode()) {
            this.board().grid.setAllReachable();
        } else {
            this.movementService.calculateReachableTiles(player, this.board().grid);
        }
        this.board.update((board) => board);
    }

    private movePlayer(cell: Cell, isTeleporting: boolean = false): void {
        const board = this.board();
        const player = this.player();
        if (!player) return;

        let initialCell: Cell | null = null;
        for (const column of board.grid.cells) {
            for (const boardCell of column) {
                if (boardCell.objectPath === player.attributes.avatar) {
                    initialCell = boardCell;
                    boardCell.updateObject(boardCell.object);
                }
            }
        }

        if ((!cell.isReachable && !isTeleporting) || cell === initialCell) {
            initialCell?.placeAvatar(player.attributes.avatar);
            this.board.set(board);
            return;
        }
        const position = cellToGridCoord(cell);

        player.state.position = position;
        if (!isTeleporting) {
            player.state.movementLeft = Math.max(0, player.state.movementLeft - cell.getMovementCost());
        }
        const party = this.partyId();
        if (!party) return;

        const payload: MovePlayerPayload = {
            partyId: party,
            player: player.attributes.id,
            newPosition: position,
        };

        this.gameSocketService.movePlayer(payload);

        initialCell?.updateObject(initialCell.object);
        cell.placeAvatar(player.attributes.avatar);
        this.movementService.calculateReachableTiles(player, board.grid);
        this.player.set(player);
        this.board.set(board);
    }

    private isFreeDebugDestination(cell: Cell): boolean {
        const hasPlayer = !!this.getPlayerAtCell(cell);
        const hasObject = !!cell.object || (!!cell.objectPath && !cell.isAvatar);
        return cell.texture !== WALL && !hasPlayer && !hasObject;
    }

    private getCellInDirection(direction: Direction): Cell | null {
        const player = this.player();
        if (!player) return null;

        const directionVector = this.movementService.getDirectionVector(direction);
        const newPosition: GridCoord = {
            row: player.state.position.row + directionVector.row,
            col: player.state.position.col + directionVector.col,
        };
        return this.board().grid.cells[newPosition.col]?.[newPosition.row] ?? null;
    }

    private getPlayerAtCell(cell: Cell): PartyPlayer | undefined {
        return findPlayerAtCell(this.snapshot(), cell);
    }

    private isCombatPlayerId(playerId: string | null): boolean {
        const combat = this.combat();
        if (!combat || !playerId) return false;
        return combat.p1Id === playerId || combat.p2Id === playerId;
    }

    private updateResolvingCombat(previousSnapshot: PartySnapshot | null, snapshot: PartySnapshot): void {
        if (snapshot.combat) {
            this.clearResolvingCombat();
            return;
        }

        const playerId = this.playerId();
        const previousCombat = previousSnapshot?.combat;
        const feedback = snapshot.combatFeedback;
        if (!playerId || !previousCombat || !feedback) {
            return;
        }
        if (!this.isCombatFeedbackParticipant(feedback, playerId)) {
            return;
        }
        if (previousCombat.p1Id !== playerId && previousCombat.p2Id !== playerId) {
            return;
        }

        this.resolvingCombat.set({
            ...previousCombat,
            choices: { ...previousCombat.choices },
            posture: { ...previousCombat.posture },
            result: feedback.result,
        });

        const opponentId = previousCombat.p1Id === playerId ? previousCombat.p2Id : previousCombat.p1Id;
        this.resolvingCombatOpponent.set(snapshot.players.find((player) => player.attributes.id === opponentId));

        if (!previousCombat.lastRound) {
            this.resolvingCombatPlayerRound.set(undefined);
            this.resolvingCombatOpponentRound.set(undefined);
            return;
        }

        const playerRound = previousCombat.lastRound.p1.playerId === playerId ? previousCombat.lastRound.p1 : previousCombat.lastRound.p2;
        const opponentRound = previousCombat.lastRound.p1.playerId === playerId ? previousCombat.lastRound.p2 : previousCombat.lastRound.p1;
        this.resolvingCombatPlayerRound.set(playerRound);
        this.resolvingCombatOpponentRound.set(opponentRound);
    }

    private clearResolvingCombat(): void {
        this.resolvingCombat.set(null);
        this.resolvingCombatOpponent.set(undefined);
        this.resolvingCombatPlayerRound.set(undefined);
        this.resolvingCombatOpponentRound.set(undefined);
    }

    dismissCombatNotification(): void {
        this.clearCombatNotificationTimeout();
        this.combatNotification.set(null);
    }

    handleCombatFinishingAnimationCompleted(): void {
        this.clearResolvingCombat();
    }

    private hideAllReachableTiles(): void {
        this.board().grid.resetReachable();
        this.board.update((board) => board);
    }

    private leaveCurrentSession(shouldNavigate: boolean): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        if (!partyId || !playerId || this.redirected) {
            return;
        }
        if (this.isOrganizer() && this.debugMode()) {
            this.gameSocketService.toggleDebugMode(partyId, playerId);
        }

        this.redirected = true;
        this.clearCombatNotificationTimeout();
        this.gameSocketService.leaveSession({ partyId, playerId });
        this.partyService.clearParty();
        if (shouldNavigate) {
            void this.navigateHome();
        }
    }

    private appendSystemMessage(body: string): void {
        this.messages.update((messages) => [...messages.slice(-MAX_MESSAGE_HISTORY),
        {
            name: 'Systeme',
            message: body,
            userId: 'sys',
            at: new Date().toISOString(),
        }],
        );
    }

    private async navigateHome(): Promise<void> {
        this.redirected = true;
        this.partyService.clearParty();
        await this.router.navigate([APP_ROUTE_LINKS.home]);
    }

    private handleCombatFeedback(previousSnapshot: PartySnapshot | null, snapshot: PartySnapshot): void {
        const feedback = snapshot.combatFeedback;
        if (!previousSnapshot || !feedback || previousSnapshot.combatFeedback?.id === feedback.id) {
            return;
        }

        const playerId = this.playerId();
        if (!playerId || !this.isCombatFeedbackParticipant(feedback, playerId)) {
            return;
        }

        this.combatNotification.set({
            feedbackId: feedback.id,
            title: this.getCombatFeedbackTitle(feedback, playerId),
            message: this.getCombatFeedbackMessage(feedback, playerId),
        });

        this.clearCombatNotificationTimeout();
        this.combatNotificationTimeout = setTimeout(() => {
            this.combatNotification.update((currentNotification) => {
                if (currentNotification?.feedbackId !== feedback.id) return currentNotification;
                return null;
            });
            this.combatNotificationTimeout = null;
        }, COMBAT_NOTIFICATION_DURATION_MS);
    }

    private isCombatFeedbackParticipant(feedback: CombatFeedback, playerId: string): boolean {
        return feedback.p1Id === playerId || feedback.p2Id === playerId;
    }

    private getCombatFeedbackTitle(feedback: CombatFeedback, playerId: string): string {
        const winnerId = feedback.result.winnerId;
        if (winnerId === null) return 'Egalite';
        return winnerId === playerId ? 'Victoire' : 'Defaite';
    }

    private getCombatFeedbackMessage(feedback: CombatFeedback, playerId: string): string {
        if (feedback.result.winnerId === null) {
            return 'Le combat se termine sans vainqueur.';
        }

        if (feedback.result.endedByAbandon) {
            return feedback.result.winnerId === playerId
                ? 'Votre adversaire a abandonne le combat.'
                : 'Le combat est perdu par abandon.';
        }

        return feedback.result.winnerId === playerId
            ? 'Vous remportez le combat.'
            : 'Vous perdez le combat.';
    }

    private clearCombatNotificationTimeout(): void {
        if (!this.combatNotificationTimeout) return;
        clearTimeout(this.combatNotificationTimeout);
        this.combatNotificationTimeout = null;
    }

    private async syncRenderableAssets(snapshot: PartySnapshot): Promise<void> {
        const assetPaths = this.collectRenderableAssetPaths(snapshot);
        if (!assetPaths.length) return;

        if (!this.hasCompletedInitialAssetLoad) {
            this.loadingMessage.set('Preparation des textures...');
            await this.preloadAssets(assetPaths);
            return;
        }

        void this.preloadAssets(assetPaths);
    }

    private async completeInitialAssetLoadAfterRender(): Promise<void> {
        if (this.hasCompletedInitialAssetLoad) return;
        await this.waitForNextFrame();
        this.completeInitialAssetLoad();
    }

    private completeInitialAssetLoad(): void {
        if (this.hasCompletedInitialAssetLoad) return;
        this.hasCompletedInitialAssetLoad = true;
        this.isAssetLoading.set(false);
    }

    private collectBoardAssetPaths(): string[] {
        const assetPaths = new Set<string>();
        for (const column of this.board().grid.cells) {
            for (const cell of column) {
                this.addAssetPath(assetPaths, cell.path);
                this.addAssetPath(assetPaths, cell.objectPath);
            }
        }
        return [...assetPaths];
    }

    private collectRenderableAssetPaths(snapshot: PartySnapshot): string[] {
        const assetPaths = new Set(this.collectBoardAssetPaths());
        for (const player of snapshot.players) {
            this.addAssetPath(assetPaths, player.attributes.avatar);
        }

        this.addAssetPath(assetPaths, this.player()?.attributes.avatar);
        return [...assetPaths];
    }

    private addAssetPath(assetPaths: Set<string>, path: string | null | undefined): void {
        const normalizedPath = path?.trim();
        if (!normalizedPath || !normalizedPath.includes('assets/')) return;
        assetPaths.add(normalizedPath);
    }

    private async preloadAssets(assetPaths: string[]): Promise<void> {
        await Promise.all(assetPaths.map((assetPath) => this.preloadAsset(assetPath)));
    }

    private preloadAsset(assetPath: string): Promise<void> {
        const existingPromise = this.preloadedAssetPromises.get(assetPath);
        if (existingPromise) return existingPromise;

        const preloadPromise = new Promise<void>((resolve) => {
            const image = new Image();
            let settled = false;

            const finish = () => {
                if (settled) return;
                settled = true;
                image.onload = null;
                image.onerror = null;
                resolve();
            };

            const timeoutId = setTimeout(() => {
                clearTimeout(timeoutId);
                finish();
            }, ASSET_PRELOAD_TIMEOUT_MS);

            image.onload = () => {
                clearTimeout(timeoutId);
                finish();
            };
            image.onerror = () => {
                clearTimeout(timeoutId);
                finish();
            };
            image.src = assetPath;

            if (image.complete) {
                clearTimeout(timeoutId);
                finish();
            }
        });

        this.preloadedAssetPromises.set(assetPath, preloadPromise);
        return preloadPromise;
    }

    private async waitForNextFrame(): Promise<void> {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }

}
