import { Directive } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TILE_ID_TO_NAME } from '@app/constants/board-mapping.constants';
import {
    collectBoardAssetPaths,
    preloadAssetPaths,
} from '@app/pages/game-page/game-page-assets.utils';
import {
    collectJournalMessages,
    loadGameBoard,
    renderSnapshotOnBoard,
    serializeBoardGrid,
    waitForSnapshot,
} from '@app/pages/game-page/game-page.helpers';
import { ChatMessage } from '@app/services/lobby/lobby-client.types';
import { PartyContext } from '@app/services/party/party.types';
import { GameEndedPayload, TileUpdatedPayload } from '@app/services/socket/game-socket.types';
import { Message } from '@common/message';
import {
    PartySnapshot,
    SessionState,
    TurnPhase,
    TurnState,
} from '@common/party';
import { GamePageComponentBoardBase } from './game-page.component.board';

@Directive()
export abstract class GamePageComponentSessionBase extends GamePageComponentBoardBase {

    protected async bootstrapSession(context: PartyContext): Promise<void> {
        if (context.gameId) {
            this.loadingMessage.set('Chargement de la carte...');
            const boardLoaded = await this.loadBoard(context.gameId);
            if (!boardLoaded) {
                await this.navigateHome();
                return;
            }

            this.loadingMessage.set('Preparation du plateau...');
            void preloadAssetPaths(collectBoardAssetPaths(this.board()), this.animationPreloadService, this.preloadedAssetPromises);
        }

        if (context.player.attributes.isOrganizer) {
            await this.bootstrapOrganizer(context);
            return;
        }

        await this.bootstrapGuest(context);
    }

    protected async bootstrapOrganizer(context: PartyContext): Promise<void> {
        const existingSnapshot = await this.gameSocketService.getSnapshot(context.partyId);
        if (existingSnapshot) {
            await this.handleSessionUpdated(existingSnapshot);
            return;
        }
        if (this.hasCreatedSession) return;

        const spawnPoints = this.spawnPoints();
        if (!spawnPoints.length) {
            this.notificationService.showError("Aucun point d'apparition disponible pour cette carte.");
            await this.navigateHome();
            return;
        }
        const sanctuaries = this.sanctuaries();

        this.hasCreatedSession = true;
        this.gameSocketService.createSession({
            partyId: context.partyId,
            gameId: context.gameId,
            sanctuaries,
            mode: context.gameMode,
            host: context.player,
            spawnPoints,
            grid: serializeBoardGrid(this.board()),
            objects: this.editBoardService.getObjects(),
            virtualPlayers: context.virtualPlayers ?? [],
        });
    }

    protected async ensureLobbyMembership(context: PartyContext): Promise<void> {
        if (!context.partyId) return;

        const currentLobby = this.lobbyClient.getCurrentLobby();
        if (currentLobby?.id === context.partyId) return;

        await this.lobbyClient.joinLobby(
            context.partyId,
            context.player.attributes.id,
            context.player.attributes.name,
            context.player.attributes.avatar,
        );
    }

    protected async bootstrapGuest(context: PartyContext): Promise<void> {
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

        if (snapshot.players.some((player) => player.attributes.id === context.player.attributes.id) || this.hasJoinedSession) return;

        this.hasJoinedSession = true;
        this.gameSocketService.joinSession({
            partyId: context.partyId,
            player: context.player,
        });
    }

    protected subscribeToSocketEvents(): void {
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
                this.appendJournalMessage('La session de jeu est fermee.');
                if (this.gameEndReason()) {
                    return;
                }
                void this.navigateHome();
            });

        this.gameSocketService
            .onTileUpdated()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((payload) => {
                this.handleTileUpdated(payload);
            });

        this.lobbyClient
            .onChat()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((message) => {
                this.appendIncomingChatMessage(message);
            });
    }

    private handleTileUpdated(payload: TileUpdatedPayload): void {
        const cell = this.board().grid.cells[payload.pos.col]?.[payload.pos.row];
        if (!cell) return;
        const previousTexture = cell.texture;
        const texture = TILE_ID_TO_NAME.get(payload.tileId);
        if (!texture) return;
        cell.updateTexture(texture);
        this.board.update((board) => board);
        const currentPlayer = this.player();
        if (currentPlayer)
            this.updateReachableTiles(currentPlayer);

        const wasDoor = previousTexture.includes('door');
        const isDoor = texture.includes('door');
        if (wasDoor && isDoor && previousTexture !== texture) {
            const activePlayer = this.activePlayer();
            this.appendJournalMessage(texture === 'door-opened' ? `${activePlayer?.attributes.name} a ouvert une porte.`
                : `${activePlayer?.attributes.name} a ferme une porte.`);
        }
    }

    protected async handleSessionUpdated(snapshot: PartySnapshot): Promise<void> {
        const previousSnapshot = this.snapshot();
        this.snapshot.set(snapshot);
        this.syncCombatChoiceSubmissionState(previousSnapshot, snapshot);
        this.updateResolvingCombat(previousSnapshot, snapshot);

        const boardLoaded = await this.syncBoardForSnapshot(snapshot);
        if (!boardLoaded) return;

        const currentPlayer = this.updateCurrentPlayerContext(snapshot);
        this.handleCombatFeedback(previousSnapshot, snapshot);
        this.handleCombatRoundJournal(previousSnapshot, snapshot);

        const previousDebug = previousSnapshot?.debugMode ?? false;
        this.debugMode.set(snapshot.debugMode);
        const activePlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        this.activePlayer.set(snapshot.players.find((player) => player.attributes.id === activePlayerId));
        if (snapshot.turn.phase !== TurnPhase.Turn || activePlayerId !== this.playerId()) {
            this.actionPrimed.set(false);
        }

        if (snapshot.debugMode && snapshot.debugMode !== previousDebug) {
            const organizer = snapshot.players.find(p => p.attributes.isOrganizer);
            if (organizer) {
                this.appendJournalMessage(`${organizer.attributes.name} a activé le mode debug`);
            }
            if (this.isPlayerTurn()) {
                this.notificationService.showSuccess("Mode debug actif: clic droit sur une case pour s'y teleporter.");
            }
        }

        await this.syncRenderableAssets(snapshot);
        renderSnapshotOnBoard(this.board(), snapshot, this.spawnPoints());
        this.applyWalkingAnimations(previousSnapshot, snapshot);
        this.board.update((board) => board);
        if (currentPlayer) this.updateReachableTiles(currentPlayer);
        await this.completeInitialAssetLoadAfterRender();
        this.maybeStartSession(snapshot);
        for (const message of collectJournalMessages(previousSnapshot, snapshot, this.playerId())) {
            this.appendJournalMessage(message);
        }
    }

    protected handleTimerTick(turn: TurnState): void {
        const snapshot = this.snapshot();
        if (!snapshot) return;

        this.snapshot.set({ ...snapshot, turn });
        const activePlayerId = turn.order[turn.currentIndex];
        const previousActivePlayer = this.activePlayer();
        const activePlayerHasChanged = activePlayerId !== previousActivePlayer?.attributes.id;

        this.activePlayer.set(snapshot.players.find((player) => player.attributes.id === activePlayerId));
        if (turn.phase !== TurnPhase.Turn || activePlayerId !== this.playerId()) {
            this.actionPrimed.set(false);
        }
        if (activePlayerHasChanged && snapshot.state === SessionState.Started) {
            this.appendJournalMessage(`Tour de ${this.activePlayer()?.attributes.name}.`);
        }

        const currentPlayer = this.player();
        if (currentPlayer) this.updateReachableTiles(currentPlayer);

    }

    protected handleGameEnded(payload: GameEndedPayload): void {
        this.gameEndReason.set(payload.reason);
        this.appendJournalMessage(payload.reason);

        const snapshot = this.snapshot();
        if (snapshot) {
            const activePlayers = snapshot.players.filter(p => !p.state.abandoned);
            if (activePlayers.length > 0) {
                const playerNames = activePlayers.map(p => p.attributes.name).join(', ');
                const playersMessage = activePlayers.length === 1
                    ? `Joueur actif: ${playerNames}`
                    : `Joueurs actifs: ${playerNames}`;
                this.appendJournalMessage(playersMessage);
            }
        }

        this.notificationService.showSuccess(payload.reason, payload.redirectInMs);
        setTimeout(() => void this.navigateToEndGame(payload), payload.redirectInMs);
    }

    protected handleChatMessageSent(text: string): void {
        if (!this.canChat() || !text) return;
        if (text.length > this.userMessageMaxLength) {
            this.notificationService.showError(`Le message doit contenir au maximum ${this.userMessageMaxLength} caracteres.`);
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

    protected convertWaitingRoomMessages(legacyMessages: Message[]): ChatMessage[] {
        return legacyMessages.map((legacyMessage, index) => this.toChatMessage(legacyMessage, index));
    }

    protected toChatMessage(legacyMessage: Message, index: number): ChatMessage {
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

    protected maybeStartSession(snapshot: PartySnapshot): void {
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

    protected async loadBoard(gameId: string): Promise<boolean> {
        return loadGameBoard(
            gameId,
            {
                editBoardService: this.editBoardService,
                selectorService: this.selectorService,
                notificationService: this.notificationService,
                boardConfigService: this.boardConfigService,
            },
            {
                boardSignal: this.board,
                spawnPointsSignal: this.spawnPoints,
            },
        );
    }

    private async syncBoardForSnapshot(snapshot: PartySnapshot): Promise<boolean> {
        if (!snapshot.gameId || snapshot.gameId === this.gameId()) {
            return true;
        }

        this.gameId.set(snapshot.gameId);
        this.partyService.updateGameId(snapshot.gameId);
        return this.loadBoard(snapshot.gameId);
    }

    private updateCurrentPlayerContext(snapshot: PartySnapshot) {
        const currentPlayer = snapshot.players.find((player) => player.attributes.id === this.playerId());
        this.player.set(currentPlayer);

        const resolvedActivePlayer = this.resolveActivePlayer(snapshot);
        const activePlayerId = resolvedActivePlayer?.attributes.id;
        this.activePlayer.set(resolvedActivePlayer);
        if (snapshot.turn.phase !== TurnPhase.Turn || activePlayerId !== this.playerId()) this.actionPrimed.set(false);

        return currentPlayer;
    }

    private resolveActivePlayer(snapshot: PartySnapshot) {
        const activePlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        if (activePlayerId) {
            const activePlayer = snapshot.players.find(player => player.attributes.id === activePlayerId);
            if (activePlayer) return activePlayer;
        }

        return snapshot.players.find(player => player.state.active && !player.state.abandoned);
    }
}
