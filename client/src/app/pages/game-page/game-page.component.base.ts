import { computed, DestroyRef, Directive, inject, signal, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { EditorGridComponent } from '@app/components/editor-grid/editor-grid.component';
import { Size } from '@app/constants/board.constants';
import { DEFAULT_MAX_MESSAGE_LENGTH } from '@app/constants/chat.constants';
import { Board } from '@app/interfaces/board';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { CharacterAnimationManagerService } from '@app/services/animation/character-animation-manager.service';
import { BoardConfigService } from '@app/services/board/board-config.service';
import { EditBoardService } from '@app/services/board/edit-board.service';
import { SelectorService } from '@app/services/editor/selector.service';
import { MovementService } from '@app/services/game/movement.service';
import { LobbyClientService } from '@app/services/lobby/lobby-client.service';
import { ChatMessage } from '@app/services/lobby/lobby-client.types';
import { PartyService } from '@app/services/party/party.service';
import { GameSocketService } from '@app/services/socket/game-socket.service';
import { NotificationService } from '@app/services/utils/notification.service';
import { GridCoord, Sanctuary } from '@common/game';
import {
    BuffChoice,
    BuffState,
    CombatPosture,
    CombatRoundPlayerResult,
    CombatState,
    PartyId,
    PartyPlayer,
    PartySnapshot,
    PlayerId,
    TurnPhase,
} from '@common/party';
import { BuffType, PlayerBuff } from '@common/player';
import { environment } from '@environments/environment';
import {
    COMBAT_DURATION_SECONDS,
    CombatNotification,

    CRITICAL_COUNTDOWN_THRESHOLD_SECONDS,
    PlayerPanelTab,
    PRE_TURN_DURATION_SECONDS,
    TURN_DURATION_SECONDS,
} from './game-page.component.base.constants';

import {
    canSubmitCombatPosture,
    isBuffPlayerId,
    isCriticalCountdownValue,
    isPlayerCombatParticipant,
    shouldDisplayCombatUi,
    toPercentage,
} from './game-page.component.base.helpers';
import {
    computeInactiveSanctuaries,
    shouldResetCombatChoiceSubmission,
    sortPlayers,
} from './game-page.component.base.utils';


@Directive()
export abstract class GamePageComponentBase {
    protected readonly characterAnimationManager = inject(CharacterAnimationManagerService);
    protected readonly animationPreloadService = inject(AnimationPreloadService);
    protected readonly boardConfigService = inject(BoardConfigService);
    protected readonly partyService = inject(PartyService);
    protected readonly editBoardService = inject(EditBoardService);
    protected readonly selectorService = inject(SelectorService);
    protected readonly movementService = inject(MovementService);
    protected readonly gameSocketService = inject(GameSocketService);
    protected readonly notificationService = inject(NotificationService);
    protected readonly router = inject(Router);
    protected readonly activatedRoute = inject(ActivatedRoute);
    protected readonly destroyRef = inject(DestroyRef);
    protected readonly lobbyClient = inject(LobbyClientService);

    @ViewChild(EditorGridComponent) protected readonly editorGrid!: EditorGridComponent;

    protected readonly adjacentDistance = 1;
    protected readonly leaveSessionOnUnloadUrl = `${environment.serverUrl}/games/sessions/leave`;

    protected readonly partyId = signal<PartyId | null>(null);
    protected readonly playerId = signal<PlayerId | null>(null);
    protected readonly gameId = signal<string>('');
    protected readonly expectedPlayers = signal(0);
    protected readonly spawnPoints = signal<GridCoord[]>([]);
    protected readonly targetId = signal<PlayerId | null>(null);

    protected hasCreatedSession = false;
    protected hasJoinedSession = false;
    protected hasRequestedStart = false;
    protected redirected = false;
    protected combatNotificationTimeout: ReturnType<typeof setTimeout> | null = null;
    protected hasCompletedInitialAssetLoad = false;
    protected readonly preloadedAssetPromises = new Map<string, Promise<void>>();
    protected readonly walkingAnimationTimeouts = new Map<PlayerId, ReturnType<typeof setTimeout>>();
    protected abstract isPlayerTurn(): boolean;
    protected abstract canChat(): boolean;

    readonly board = signal<Board>(this.boardConfigService.createBoard());
    readonly snapshot = signal<PartySnapshot | null>(null);
    readonly player = signal<PartyPlayer | undefined>(undefined);
    readonly activePlayer = signal<PartyPlayer | undefined>(undefined);
    readonly messages = signal<ChatMessage[]>([]);
    readonly journalMessages = signal<ChatMessage[]>([]);
    readonly actionPrimed = signal(false);
    readonly actionHighlightCoords = signal<GridCoord[]>([]);
    readonly debugMode = signal(false);
    readonly gameEndReason = signal<string | null>(null);
    readonly combatNotification = signal<CombatNotification | null>(null);
    readonly isAssetLoading = signal(true);
    readonly loadingMessage = signal('Chargement de la carte...');
    readonly activePlayerPanelTab = signal<PlayerPanelTab>('character');
    readonly resolvingCombat = signal<CombatState | null>(null);
    readonly resolvingCombatOpponent = signal<PartyPlayer | undefined>(undefined);
    readonly resolvingCombatPlayerRound = signal<CombatRoundPlayerResult | undefined>(undefined);
    readonly resolvingCombatOpponentRound = signal<CombatRoundPlayerResult | undefined>(undefined);
    readonly optimisticCombatChoiceSubmitted = signal(false);

    readonly isOrganizer = computed(() => this.player()?.attributes.isOrganizer ?? false);
    readonly userMessageMaxLength = DEFAULT_MAX_MESSAGE_LENGTH;

    readonly orderedPlayers = computed(() => {
        const snapshot = this.snapshot();
        if (!snapshot) return [];

        const activePlayerId =
            snapshot.turn.order[snapshot.turn.currentIndex]
            || snapshot.players.find((player) => player.state.active && !player.state.abandoned)?.attributes.id
            || null;

        return sortPlayers(snapshot.players, activePlayerId);
    });

    readonly connectedPlayersCount = computed(() => {
        const snapshot = this.snapshot();
        if (!snapshot) return 0;
        return snapshot.players.filter((player) => !player.state.abandoned).length;
    });

    readonly boardSizeLabel = computed(() => {
        const size = this.board().size;
        switch (size) {
            case Size.Small: return 'Petite';
            case Size.Medium: return 'Moyenne';
            case Size.Large: return 'Grande';
            default: return size;
        }
    });

    readonly bonusMovementLeft = computed(() => {
        const currentPlayer = this.player();
        if (!currentPlayer) return 0;
        const movementLeft = currentPlayer.state.movementLeft;
        const baseSpeed = currentPlayer.attributes.stats.speed;
        return Math.max(0, movementLeft - baseSpeed);
    });

    readonly combat = computed<CombatState | undefined>(() => this.snapshot()?.combat);
    readonly isCombatActive = computed(() => this.snapshot()?.turn.phase === TurnPhase.Combat && !!this.combat());
    readonly isCombatParticipant = computed(() => isPlayerCombatParticipant(this.combat(), this.playerId()));
    readonly displayedCombat = computed<CombatState | undefined>(() => this.combat() ?? this.resolvingCombat() ?? undefined);
    readonly shouldShowCombatUi = computed(() =>
        shouldDisplayCombatUi(this.isCombatActive(), this.isCombatParticipant(), this.resolvingCombat() !== null),
    );

    readonly combatOpponent = computed(() => {
        const combat = this.combat();
        const playerId = this.playerId();
        const snapshot = this.snapshot();
        if (!combat || !playerId || !snapshot) return this.resolvingCombatOpponent();

        let opponentId: string | null = null;
        if (combat.p1Id === playerId) opponentId = combat.p2Id;
        else if (combat.p2Id === playerId) opponentId = combat.p1Id;
        if (!opponentId) return this.resolvingCombatOpponent();
        return snapshot.players.find((player) => player.attributes.id === opponentId) ?? this.resolvingCombatOpponent();
    });

    readonly selectedCombatPosture = computed<CombatPosture>(() => {
        const combat = this.displayedCombat();
        const playerId = this.playerId();
        if (!combat || !playerId) return CombatPosture.None;
        if (combat.p1Id === playerId) return combat.posture.p1 ?? CombatPosture.None;
        if (combat.p2Id === playerId) return combat.posture.p2 ?? CombatPosture.None;
        return CombatPosture.None;
    });

    readonly hasSubmittedCombatChoice = computed(() => {
        const combat = this.displayedCombat();
        const playerId = this.playerId();
        if (!combat || !playerId) return this.optimisticCombatChoiceSubmitted();
        if (combat.p1Id === playerId) return combat.choices.p1Submitted || this.optimisticCombatChoiceSubmitted();
        if (combat.p2Id === playerId) return combat.choices.p2Submitted || this.optimisticCombatChoiceSubmitted();
        return false;
    });

    readonly opponentSubmittedCombatChoice = computed(() => {
        const combat = this.displayedCombat();
        const playerId = this.playerId();
        if (!combat || !playerId) return false;
        if (combat.p1Id === playerId) return combat.choices.p2Submitted;
        if (combat.p2Id === playerId) return combat.choices.p1Submitted;
        return false;
    });

    readonly combatSubmissionStatusLabel = computed(() => {
        if (!this.shouldShowCombatUi()) return 'Hors combat';
        if (this.hasSubmittedCombatChoice() && this.opponentSubmittedCombatChoice()) return 'Resolution en cours';
        if (this.hasSubmittedCombatChoice()) return "En attente de l'adversaire";
        return 'En attente de votre posture';
    });

    readonly canChooseCombatPosture = computed(() => {
        const combat = this.displayedCombat();
        return canSubmitCombatPosture(this.shouldShowCombatUi(), this.resolvingCombat() !== null, this.hasSubmittedCombatChoice(), combat);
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
            if (!this.isCombatParticipant()) return '';
            return `${snapshot.combat.remainingSeconds}s`;
        }
        if (snapshot.turn.phase === TurnPhase.Turn || snapshot.turn.phase === TurnPhase.Buff)
            return `${snapshot.turn.turnRemainingSeconds}s`;
        if (snapshot.turn.phase === TurnPhase.PreTurn) return `${snapshot.turn.preTurnRemainingSeconds}s`;
        return '--';
    });

    readonly isCountdownCritical = computed(() => {
        const snapshot = this.snapshot();
        if (!snapshot) return false;
        if (snapshot.turn.phase === TurnPhase.Combat && snapshot.combat)
            return this.isCombatParticipant() && isCriticalCountdownValue(snapshot.combat.remainingSeconds, CRITICAL_COUNTDOWN_THRESHOLD_SECONDS);
        if (snapshot.turn.phase === TurnPhase.Turn || snapshot.turn.phase === TurnPhase.Buff)
            return isCriticalCountdownValue(snapshot.turn.turnRemainingSeconds, CRITICAL_COUNTDOWN_THRESHOLD_SECONDS);
        if (snapshot.turn.phase === TurnPhase.PreTurn)
            return isCriticalCountdownValue(snapshot.turn.preTurnRemainingSeconds, CRITICAL_COUNTDOWN_THRESHOLD_SECONDS);
        return false;
    });

    readonly countdownPrefix = computed(() => {
        const snapshot = this.snapshot();
        if (!snapshot || !snapshot.turn) return 'En attente';
        if (snapshot.turn.phase === TurnPhase.Combat) {
            const combat = snapshot.combat;
            if (!combat) return 'En combat';
            const p1Name = snapshot.players.find((player) => player.attributes.id === combat.p1Id)?.attributes.name ?? 'Joueur 1';
            const p2Name = snapshot.players.find((player) => player.attributes.id === combat.p2Id)?.attributes.name ?? 'Joueur 2';
            return `En combat: ${p1Name} vs ${p2Name}`;
        }
        if (snapshot.turn.phase === TurnPhase.Turn) return 'Tour';
        if (snapshot.turn.phase === TurnPhase.PreTurn) return 'Transition';
        if (snapshot.turn.phase === TurnPhase.Buff) return 'Sanctuaire';
        return 'Termine';
    });

    readonly countdownProgress = computed(() => {
        const snapshot = this.snapshot();
        if (!snapshot) return 0;
        if (snapshot.turn.phase === TurnPhase.Combat && snapshot.combat)
            return toPercentage(snapshot.combat.remainingSeconds, COMBAT_DURATION_SECONDS);
        if (snapshot.turn.phase === TurnPhase.Turn) return toPercentage(snapshot.turn.turnRemainingSeconds, TURN_DURATION_SECONDS);
        if (snapshot.turn.phase === TurnPhase.PreTurn) return toPercentage(snapshot.turn.preTurnRemainingSeconds, PRE_TURN_DURATION_SECONDS);
        return 0;
    });

    readonly currentTeamName = computed(() => {
        const playerId = this.playerId();
        if (!playerId) return this.player()?.state.team ?? null;
        return this.snapshot()?.players.find((player) => player.attributes.id === playerId)?.state.team ?? this.player()?.state.team ?? null;
    });

    readonly team1Name = computed(() => this.snapshot()?.teams?.[0]?.name ?? null);
    readonly team2Name = computed(() => this.snapshot()?.teams?.[1]?.name ?? null);

    readonly flagHolderId = computed(() =>
        this.snapshot()?.players.find((player) => !player.state.abandoned && !!player.state.carriedFlag)?.attributes.id ?? null,
    );

    readonly pendingIncomingFlagTransfer = computed(() => {
        const request = this.snapshot()?.flagTransferRequest;
        const playerId = this.playerId();
        return request && request.targetId === playerId ? request : null;
    });

    readonly pendingOutgoingFlagTransfer = computed(() => {
        const request = this.snapshot()?.flagTransferRequest;
        const playerId = this.playerId();
        return request && request.requesterId === playerId ? request : null;
    });

    readonly sanctuaries = computed(() => {
        const sanctuaries: Sanctuary[] = [];
        this.board().grid.cells.forEach((row) => {
            row.forEach((cell) => {
                if (cell.object && cell.object.texture.includes('sanctuary')) {
                    sanctuaries.push({
                        pos: { row: cell.x, col: cell.y },
                        type: cell.object.texture.includes('health') ? BuffType.Health : BuffType.Attack,
                    });
                }
            });
        });
        return sanctuaries;
    });

    readonly inactiveSanctuaries = computed(() =>
        computeInactiveSanctuaries(this.snapshot()?.sanctuaries ? this.snapshot()?.sanctuaries : [], this.sanctuaries(), this.player()),
    );

    readonly buff = computed<BuffState | undefined>(() => this.snapshot()?.buff);
    readonly isBuffActive = computed(() => this.snapshot()?.turn.phase === TurnPhase.Buff && !!this.buff());
    readonly isBuffParticipant = computed(() => isBuffPlayerId(this.buff(), this.playerId()));
    readonly displayedBuff = computed<BuffState | undefined>(() => this.buff() ?? undefined);
    readonly shouldShowBuffUi = computed(() => this.isBuffActive() && this.isBuffParticipant());

    readonly selectedSanctuary = computed(() => {
        const buff = this.buff();
        if (!buff) return undefined;
        const pos = buff.sanctuaryPos;
        return this.sanctuaries().find((sanctuary) => sanctuary.pos.col === pos.col && sanctuary.pos.row === pos.row);
    });

    readonly selectedBuffChoice = computed(() => {
        const buff = this.displayedBuff();
        const playerId = this.playerId();
        if (!buff || !playerId) return BuffChoice.None;
        if (buff.pId === playerId) return buff.choice;
        return BuffChoice.None;
    });

    readonly hasSubmittedBuffChoice = computed(() => {
        const buff = this.displayedBuff();
        const playerId = this.playerId();
        if (!buff || !playerId) return false;
        if (buff.pId === playerId) return buff.playerSubmitted;
        return false;
    });

    readonly canChooseBuffOption = computed(() => this.shouldShowBuffUi() && !this.hasSubmittedBuffChoice());

    readonly canPlayerUseSanctuary = computed(() => {
        const buff = this.player()?.state.buff;
        const sanctuary = this.selectedSanctuary();
        if (!sanctuary) return false;
        if (!buff) return true;
        const playerBuff = buff[sanctuary.type as keyof PlayerBuff];
        if (!playerBuff) return true;
        return playerBuff.timeSinceBuffed === undefined && playerBuff.sanctuaryPos === undefined;
    });

    protected markCombatChoiceSubmittedOptimistically(): void {
        this.optimisticCombatChoiceSubmitted.set(true);
    }

    protected syncCombatChoiceSubmissionState(previousSnapshot: PartySnapshot | null, snapshot: PartySnapshot): void {
        const playerId = this.playerId();
        if (!playerId) return;

        const shouldReset = shouldResetCombatChoiceSubmission(previousSnapshot, snapshot, playerId);
        if (shouldReset) {
            this.optimisticCombatChoiceSubmitted.set(false);
        } else {
            const combat = snapshot.combat;
            const hasServerSubmission = combat?.p1Id === playerId ? combat.choices.p1Submitted : combat?.choices.p2Submitted;
            if (hasServerSubmission) this.optimisticCombatChoiceSubmitted.set(true);
        }
    }
}