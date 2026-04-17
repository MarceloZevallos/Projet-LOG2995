import { Directive, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { Cell, CellClickEvent } from '@app/classes/cell';
import { KeyboardKey } from '@app/constants/editor.constants';
import { DiceOption } from '@app/constants/game-creation-page.constants';
import { canPlayersFight } from '@app/pages/game-page/game-page.helpers';
import { Direction } from '@app/services/game/movement.types';
import { PartyContext } from '@app/services/party/party.types';
import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { ExecuteAttackPayload, RequestReverseDoorPayload } from '@app/services/socket/game-socket.types';
import { isTypingTarget } from '@app/utils/input-target.util';
import { isUnloadShortcut } from '@app/utils/unload-shortcut.util';
import { generateUserId } from '@app/utils/user-id.util';
import {
    BuffChoice,
    CombatPosture,
    GameMode,
    PartyPlayer,
    TurnPhase,
} from '@common/party';
import {
    LEGACY_LOCAL_GAME_ID,
    LEGACY_LOCAL_PARTY_ID,
    PlayerPanelTab,
} from './game-page.component.base.constants';
import { GamePageComponentSessionBase } from './game-page.component.session';

@Directive()
export abstract class GamePageComponentInteractionBase extends GamePageComponentSessionBase implements OnInit, OnDestroy {
    readonly sanctuaryService = inject(SanctuaryService);

    chooseBuffOption(option: BuffChoice): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        const selectedSanctuary = this.selectedSanctuary();
        if (!partyId || !playerId || !this.canChooseBuffOption() || !selectedSanctuary) return;

        this.gameSocketService.chooseBuffOption({ partyId, playerId, option, sanctuaryPos: selectedSanctuary.pos });
    }

    isCtfMode(): boolean {
        return (this.snapshot()?.mode ?? this.partyService.context()?.gameMode) === GameMode.Ctf;
    }

    playerHasFlag(currentPlayer: PartyPlayer | undefined | null): boolean {
        return !!currentPlayer?.state.carriedFlag;
    }

    isVirtualPlayer(currentPlayer: PartyPlayer): boolean {
        return !!currentPlayer.attributes.isVirtual;
    }

    getTeamBadgeClass(currentPlayer: PartyPlayer): string | null {
        if (!this.isCtfMode() || !currentPlayer.state.team) return null;
        if (currentPlayer.state.team === this.team1Name()) return 'player-badge-team-1';
        if (currentPlayer.state.team === this.team2Name()) return 'player-badge-team-2';
        return null;
    }

    canInitiateFlagTransfer(targetPlayer: PartyPlayer): boolean {
        if (!this.isCtfMode() || !!this.snapshot()?.flagTransferRequest) return false;

        const currentPlayer = this.player();
        if (!this.isPlayerTurn() || !currentPlayer || currentPlayer.state.actionLeft <= 0) {
            return false;
        }
        if (currentPlayer.attributes.id === targetPlayer.attributes.id) {
            return false;
        }
        if (currentPlayer.state.abandoned || targetPlayer.state.abandoned) {
            return false;
        }
        if (!currentPlayer.state.team || currentPlayer.state.team !== targetPlayer.state.team) {
            return false;
        }

        const currentPlayerHasFlag = this.playerHasFlag(currentPlayer);
        const targetPlayerHasFlag = this.playerHasFlag(targetPlayer);
        if (currentPlayerHasFlag === targetPlayerHasFlag) return false;

        return this.areCardinallyAdjacent(currentPlayer.state.position, targetPlayer.state.position);
    }

    requestFlagTransfer(targetPlayer: PartyPlayer): void {
        const partyId = this.partyId();
        const requesterId = this.playerId();
        if (!partyId || !requesterId || !this.canInitiateFlagTransfer(targetPlayer)) return;

        this.gameSocketService.requestFlagTransfer({
            partyId,
            requesterId,
            targetId: targetPlayer.attributes.id,
        });
    }

    respondToFlagTransfer(accept: boolean): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        if (!partyId || !playerId || !this.pendingIncomingFlagTransfer()) return;

        this.gameSocketService.respondToFlagTransfer({
            partyId,
            playerId,
            accept,
        });
    }

    getFlagTransferLabel(targetPlayer: PartyPlayer): string {
        return this.playerHasFlag(this.player()) && !this.playerHasFlag(targetPlayer) ? 'Donner le drapeau' : 'Demander le drapeau';
    }

    getFlagTransferPrompt(): string {
        const request = this.pendingIncomingFlagTransfer();
        if (!request) return '';

        const requester = this.findPlayerById(request.requesterId);
        const requesterName = requester?.attributes.name ?? 'Un coequipier';
        return this.playerHasFlag(requester)
            ? `${requesterName} veut vous donner le drapeau.`
            : `${requesterName} vous demande le drapeau.`;
    }

    getPendingFlagTransferStatus(): string {
        const request = this.pendingOutgoingFlagTransfer();
        if (!request) return '';

        const targetPlayer = this.findPlayerById(request.targetId);
        const targetName = targetPlayer?.attributes.name ?? 'votre coequipier';
        return this.playerHasFlag(this.player())
            ? `En attente de la reponse de ${targetName} pour donner le drapeau.`
            : `En attente de la reponse de ${targetName} pour obtenir le drapeau.`;
    }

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
        this.initializeMessageZone(this.convertWaitingRoomMessages(context.waitingRoomMessages ?? []));
        this.lobbyClient.connect();
        this.subscribeToSocketEvents();
        await this.ensureLobbyMembership(context);
        await this.bootstrapSession(context);
    }

    ngOnDestroy(): void {
        this.clearCombatNotificationTimeout();
        this.clearWalkingAnimationTimeouts();

        if (!this.redirected) {
            this.lobbyClient.disconnect();
        }
        this.leaveCurrentSession(false);
    }

    protected resolveInitialContext(): PartyContext | null {
        const existingContext = this.partyService.context();
        if (existingContext) return existingContext;

        const legacyCreate = this.isLegacyCreateRequested();
        if (!legacyCreate) return null;

        const gameId = this.resolveLegacyGameId();
        const context: PartyContext = {
            partyId: LEGACY_LOCAL_PARTY_ID,
            gameId,
            gameMode: GameMode.Classic,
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
                    attack: { base: 15, dice: DiceOption.D6 },
                    defense: { base: 10, dice: DiceOption.D4 },
                },
                isOrganizer: true,
            }),
        };

        this.partyService.setContext(context);
        return context;
    }

    private readonly resolveLegacyGameId = (): string => this.readRouteQueryParam('gameId') || LEGACY_LOCAL_GAME_ID;

    private readonly isLegacyCreateRequested = (): boolean => this.readRouteQueryParam('create') === 'true';

    private readRouteQueryParam(name: string): string | null {
        const routeSnapshot = this.activatedRoute.snapshot;
        return routeSnapshot.queryParamMap.get(name);
    }

    @HostListener('window:pagehide')
    handlePageHide(): void {
        this.leaveCurrentSession(false, true);
    }

    @HostListener('window:beforeunload')
    handleBeforeUnload(): void {
        this.leaveCurrentSession(false, true);
    }

    @HostListener('window:keydown', ['$event'])
    handleRefreshShortcut(event: KeyboardEvent): void {
        if (!isUnloadShortcut(event)) return;
        this.leaveCurrentSession(false, true);
    }

    @HostListener('window:keyup', ['$event'])
    handleKeyboard(event: KeyboardEvent): void {
        if (isTypingTarget(event.target)) return;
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
        if (targetCell) this.movePlayer(targetCell);
    }

    @HostListener('window:keydown', ['$event'])
    handleDebugShortcut(event: KeyboardEvent): void {
        if (isTypingTarget(event.target)) return;
        if (event.repeat) return;
        if (event.key.toLowerCase() !== KeyboardKey.M || !this.isOrganizer()) return;

        event.preventDefault();
        const nextMode = !this.debugMode();
        this.debugMode.set(nextMode);
        this.partyService.updateDebugMode(nextMode);

        const partyId = this.partyId();
        const playerId = this.playerId();
        if (partyId && playerId) this.gameSocketService.toggleDebugMode(partyId, playerId);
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
        const currentPlayerId = this.player()?.attributes.id;
        if (!snapshot || !currentPlayerId) return false;

        const currentPlayer = snapshot.players.find((player) => player.attributes.id === currentPlayerId);
        return !!currentPlayer && !currentPlayer.state.abandoned;
    }

    prepareAction(): void {
        if (!this.isPlayerTurn()) return;

        const nextState = !this.actionPrimed();
        this.actionPrimed.set(nextState);
        this.appendJournalMessage(nextState ? 'Mode action armé. Cliquez une cible adjacente.' : 'Mode action annulé.');
    }

    endTurn(): void {
        const partyId = this.partyId();
        if (!partyId) return;

        if (this.debugMode() && this.isOrganizer()) {
            const activePlayerId = this.activePlayer()?.attributes.id ?? '';
            if (!activePlayerId) return;
            this.actionPrimed.set(false);
            this.gameSocketService.endTurn({ partyId, playerId: activePlayerId });
            return;
        }

        const playerId = this.playerId();
        if (!playerId) return;

        this.actionPrimed.set(false);
        this.gameSocketService.endTurn({ partyId, playerId });
    }

    abandon(): void {
        if (this.debugMode() && this.isOrganizer()) {
            this.debugMode.set(false);
        }
        this.leaveCurrentSession(true);
    }

    selectPlayerPanelTab(tab: PlayerPanelTab): void {
        this.activePlayerPanelTab.set(tab);
    }

    onCellClick(eventData: CellClickEvent): void {
        if (!this.actionPrimed() || !this.isPlayerTurn()) return;
        const invalidMessage = 'Cible invalide pour l\'action.';

        const isDoor = eventData.cell.texture.includes('door');
        const target = this.getPlayerAtCell(eventData.cell);
        const sanctuaryPos = this.sanctuaryService.getSanctuaryPos(eventData.cell, this.board().grid);
        const player = this.player();
        if (!player) return;

        if (target) {
            if (!canPlayersFight(player, target, this.adjacentDistance)) {
                this.appendJournalMessage(invalidMessage);
                return;
            }

            this.targetId.set(target.attributes.id);
            this.actionPrimed.set(false);
            this.attack();
        } else if (sanctuaryPos) {
            if (!this.sanctuaryService.isSanctuaryActive(sanctuaryPos, this.inactiveSanctuaries())) {
                this.appendJournalMessage('Le sanctuaire est inactif');
                return;
            }

            if (!this.canUseSanctuary(sanctuaryPos)) {
                this.appendJournalMessage('Vous avez deja un bonus actif de ce type.');
                return;
            }

            this.actionPrimed.set(false);
            this.buffPlayer(sanctuaryPos);
            return;
        } else if (isDoor) {
            this.actionPrimed.set(false);
            this.reverseDoor(eventData.cell);
            return;
        }

        this.appendJournalMessage(invalidMessage);
    }

    private reverseDoor(cell: Cell) {
        const partyId = this.partyId();
        const playerId = this.playerId();
        if (!partyId || !playerId || !cell) return;

        const payload: RequestReverseDoorPayload = {
            partyId,
            playerId,
            cellPos: { row: cell.x, col: cell.y },
        };

        this.gameSocketService.reverseDoor(payload);
    }

    onCellRightClick(eventData: CellClickEvent): void {
        if (!this.debugMode()) {
            const playerOnCell = this.getPlayerAtCell(eventData.cell);
            this.editorGrid.showTooltip(eventData.cell, eventData.event, playerOnCell);
            return;
        }

        if (!this.isPlayerTurn() || !this.isFreeDebugDestination(eventData.cell)) return;

        this.movePlayer(eventData.cell, true);
    }

    onMessageSent(text: string): void {
        this.handleChatMessageSent(text);
    }

    chooseCombatPosture(posture: CombatPosture): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        if (!partyId || !playerId || !this.canChooseCombatPosture()) return;

        this.markCombatChoiceSubmittedOptimistically();
        this.gameSocketService.chooseCombatPosture({ partyId, playerId, posture });
    }

    protected attack(): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        const targetId = this.targetId();
        if (!partyId || !playerId || !targetId) return;

        const payload: ExecuteAttackPayload = { partyId, attackerId: playerId, targetId };
        this.gameSocketService.executeAttack(payload);
        this.appendJournalMessage('Vous avez lance une attaque.');
    }
}
