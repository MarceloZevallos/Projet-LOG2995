import { Directive } from '@angular/core';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';
import {
    collectRenderableAssetPaths as collectGamePageRenderableAssetPaths,
    preloadAssetPaths,
    splitInitialCriticalAssetPaths,
    waitForNextFrame,
} from '@app/pages/game-page/game-page-assets.utils';
import { getCombatFeedbackMessage, getCombatFeedbackTitle, isCombatFeedbackParticipant } from '@app/pages/game-page/game-page-combat-feedback.utils';
import { ChatMessage } from '@app/services/lobby/lobby-client.types';
import {
    CompleteCombatRoundAnimationPayload,
    GameEndedPayload,
} from '@app/services/socket/game-socket.types';
import { isSystemChatMessage } from '@app/utils/chat-message.utils';
import { dispatchKeepaliveJsonRequest } from '@app/utils/keepalive-request.util';
import { PartySnapshot, PlayerId } from '@common/party';
import {
    GamePageComponentBase,
} from './game-page.component.base';
import { COMBAT_NOTIFICATION_DURATION_MS } from './game-page.component.base.constants';
import { MAX_MESSAGE_HISTORY } from './game-page.helpers';
@Directive()
export abstract class GamePageComponentSupportBase extends GamePageComponentBase {

    protected clearResolvingCombat(): void {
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

    handleCombatRoundAnimationCompleted(round: number): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        const combat = this.snapshot()?.combat;
        if (!partyId || !playerId || !combat || combat.result) return;
        if (!this.isCombatParticipant()) return;
        if (combat.lastRound?.round !== round) return;

        const payload: CompleteCombatRoundAnimationPayload = { partyId, playerId, round };
        this.gameSocketService.completeCombatRoundAnimation(payload);
    }

    protected hideAllReachableTiles(): void {
        this.board().grid.resetReachable();
        this.board.update((board) => board);
    }

    protected leaveCurrentSession(shouldNavigate: boolean, preferKeepaliveRequest = false): void {
        const partyId = this.partyId();
        const playerId = this.playerId();
        if (!partyId || !playerId || this.redirected) {
            return;
        }

        this.redirected = true;
        this.clearCombatNotificationTimeout();
        if (!preferKeepaliveRequest && this.isOrganizer() && this.debugMode()) {
            this.gameSocketService.toggleDebugMode(partyId, playerId);
        }

        const leavePayload = { partyId, playerId };
        const hasSentKeepaliveRequest = preferKeepaliveRequest && dispatchKeepaliveJsonRequest(this.leaveSessionOnUnloadUrl, leavePayload);
        if (!hasSentKeepaliveRequest) {
            this.gameSocketService.leaveSession(leavePayload);
        }

        this.partyService.clearParty();
        if (shouldNavigate) {
            this.lobbyClient.disconnect();
            void this.navigateHome();
        }
    }


    protected initializeMessageZone(messages: ChatMessage[]): void {
        const chatMessages = messages.filter((message) => !isSystemChatMessage(message));
        this.messages.set(chatMessages);
    }

    protected appendIncomingChatMessage(message: ChatMessage): void {
        if (isSystemChatMessage(message)) return;
        this.messages.update((messages) => [...messages, message]);
    }

    protected appendJournalMessage(body: string): void {
        this.journalMessages.update((messages) => [
            ...messages.slice(-MAX_MESSAGE_HISTORY),
            { name: 'Journal', message: body, userId: 'journal', at: new Date().toISOString() },
        ]);
    }

    protected handleCombatRoundJournal(previousSnapshot: PartySnapshot | null, snapshot: PartySnapshot): void {
        const combat = snapshot.combat;
        if (!this.shouldLogCombatRound(previousSnapshot, combat)) {
            return;
        }

        const round = combat.lastRound;
        if (!round) return;

        const currentPlayerId = this.playerId();
        if (!currentPlayerId) return;

        const playerNames = this.getCombatPlayerNames(snapshot, round);

        const isP1 = round.p1.playerId === currentPlayerId;
        const playerRound = isP1 ? round.p1 : round.p2;
        const opponentRound = isP1 ? round.p2 : round.p1;
        const opponentName = isP1 ? playerNames.p2 : playerNames.p1;

        const attackCalc = this.formatCombatCalculation('Attaque', playerRound.attack);
        const defenseCalc = this.formatCombatCalculation('Défense', playerRound.defense);
        const opponentAttackCalc = this.formatCombatCalculation(`Attaque de ${opponentName}`, opponentRound.attack);
        const opponentDefenseCalc = this.formatCombatCalculation(`Défense de ${opponentName}`, opponentRound.defense);
        const playerDelta = `Différence attaque vs défense de ${opponentName}: ${playerRound.attackDelta}`;
        const opponentDelta = `Différence attaque de ${opponentName} vs votre défense: ${opponentRound.attackDelta}`;

        const calculationsMessage = `${attackCalc}\n${defenseCalc}\n${opponentAttackCalc}\n${opponentDefenseCalc}\n${playerDelta}\n${opponentDelta}`;

        this.journalMessages.update((messages) => [
            ...messages.slice(-MAX_MESSAGE_HISTORY),
            { name: 'Combat', message: calculationsMessage, userId: 'combat', at: new Date().toISOString() },
        ]);

        const playerDamageMsg = playerRound.damageDealt > 0
            ? `Vous avez infligé ${playerRound.damageDealt} dégâts à ${opponentName} (vie restante: ${opponentRound.remainingHealth})`
            : `Vous avez attaqué ${opponentName} mais n'avez pas infligé de dégâts`;

        const opponentDamageMsg = opponentRound.damageDealt > 0
            ? `${opponentName} vous a infligé ${opponentRound.damageDealt} dégâts (votre vie restante: ${playerRound.remainingHealth})`
            : `${opponentName} vous a attaqué mais n'a pas infligé de dégâts`;

        const damageMessage = `${playerDamageMsg}\n${opponentDamageMsg}`;

        this.journalMessages.update((messages) => [
            ...messages.slice(-MAX_MESSAGE_HISTORY),
            { name: 'Combat', message: damageMessage, userId: 'combat', at: new Date().toISOString() },
        ]);
    }

    private shouldLogCombatRound(
        previousSnapshot: PartySnapshot | null,
        combat: PartySnapshot['combat'],
    ): combat is NonNullable<PartySnapshot['combat']> {
        const playerId = this.playerId();
        if (!playerId || !combat || !combat.lastRound) {
            return false;
        }

        const previousRound = previousSnapshot?.combat?.lastRound;
        if (previousRound && previousRound.round === combat.lastRound.round) {
            return false;
        }

        return combat.p1Id === playerId || combat.p2Id === playerId;
    }

    private getCombatPlayerNames(
        snapshot: PartySnapshot,
        round: NonNullable<PartySnapshot['combat']>['lastRound'],
    ): { p1: string; p2: string } {
        if (!round) {
            return { p1: 'Joueur 1', p2: 'Joueur 2' };
        }

        const p1Player = snapshot.players.find((player) => player.attributes.id === round.p1.playerId);
        const p2Player = snapshot.players.find((player) => player.attributes.id === round.p2.playerId);
        return {
            p1: p1Player?.attributes.name || 'Joueur 1',
            p2: p2Player?.attributes.name || 'Joueur 2',
        };
    }

    private formatCombatCalculation(
        type: string,
        detail: { base: number; postureBonus: number; dice: number; penalty: number; total: number },
    ): string {
        const parts = [`base: ${detail.base}`, `posture: ${detail.postureBonus}`, `dé: ${detail.dice}`];
        if (detail.penalty !== 0) {
            parts.push(`pénalité: ${detail.penalty}`);
        }
        return `${type}: ${parts.join(', ')} → total: ${detail.total}`;
    }

    protected async navigateHome(): Promise<void> {
        this.redirected = true;
        this.partyService.clearParty();
        await this.router.navigate([APP_ROUTE_LINKS.home]);
    }

    protected async navigateToEndGame(payload: GameEndedPayload): Promise<void> {
        this.redirected = true;
        const context = this.partyService.context();
        await this.router.navigate([APP_ROUTE_LINKS.endGame], {
            state: {
                chatMessages: this.messages(),
                journalMessages: this.journalMessages(),
                gameMode: this.snapshot()?.mode ?? null,
                abandonedPlayerIds: this.snapshot()?.players.filter((player) => player.state.abandoned).map((player) => player.attributes.id) ?? [],
                statistics: payload.statistics,
                playerSummaries: payload.playerSummaries,
                reason: payload.reason,
                winnerAvatar: payload.winnerAvatar,
                winnerId: payload.winnerId,
                winnerName: payload.winnerName,

                partyContext: context,
            },
        });
    }

    protected handleCombatFeedback(previousSnapshot: PartySnapshot | null, snapshot: PartySnapshot): void {
        const feedback = snapshot.combatFeedback;
        if (!previousSnapshot || !feedback || previousSnapshot.combatFeedback?.id === feedback.id) {
            return;
        }

        const playerId = this.playerId();
        if (!playerId || !isCombatFeedbackParticipant(feedback, playerId)) {
            return;
        }

        this.combatNotification.set({
            feedbackId: feedback.id,
            title: getCombatFeedbackTitle(feedback, playerId),
            message: getCombatFeedbackMessage(feedback, playerId),
        });

        this.clearCombatNotificationTimeout();
        this.combatNotificationTimeout = setTimeout(() => {
            this.combatNotification.update((notification) => {
                if (notification?.feedbackId !== feedback.id) return notification;
                return null;
            });
            this.combatNotificationTimeout = null;
        }, COMBAT_NOTIFICATION_DURATION_MS);
    }

    protected clearCombatNotificationTimeout(): void {
        if (!this.combatNotificationTimeout) return;
        clearTimeout(this.combatNotificationTimeout);
        this.combatNotificationTimeout = null;
    }

    protected clearWalkingAnimationTimeout(playerId: PlayerId): void {
        const timeoutId = this.walkingAnimationTimeouts.get(playerId);
        if (!timeoutId) return;

        clearTimeout(timeoutId);
        this.walkingAnimationTimeouts.delete(playerId);
    }

    protected clearWalkingAnimationTimeouts(): void {
        for (const timeoutId of this.walkingAnimationTimeouts.values()) {
            clearTimeout(timeoutId);
        }
        this.walkingAnimationTimeouts.clear();
    }

    protected collectRenderableAssetPaths(snapshot: PartySnapshot): string[] {
        return collectGamePageRenderableAssetPaths(this.board(), snapshot, this.player(), this.characterAnimationManager);
    }

    protected async syncRenderableAssets(snapshot: PartySnapshot): Promise<void> {
        const assetPaths = this.collectRenderableAssetPaths(snapshot);
        if (!assetPaths.length) return;

        if (!this.hasCompletedInitialAssetLoad) {
            this.loadingMessage.set('Preparation des textures et animations...');
            const { critical, deferred } = splitInitialCriticalAssetPaths(assetPaths);
            if (critical.length) {
                await preloadAssetPaths(critical, this.animationPreloadService, this.preloadedAssetPromises);
            }
            if (deferred.length) {
                void preloadAssetPaths(deferred, this.animationPreloadService, this.preloadedAssetPromises);
            }
            return;
        }

        void preloadAssetPaths(assetPaths, this.animationPreloadService, this.preloadedAssetPromises);
    }

    protected async completeInitialAssetLoadAfterRender(): Promise<void> {
        if (this.hasCompletedInitialAssetLoad) return;
        await waitForNextFrame();
        this.completeInitialAssetLoad();
    }

    protected completeInitialAssetLoad(): void {
        if (this.hasCompletedInitialAssetLoad) return;
        this.hasCompletedInitialAssetLoad = true;
        this.isAssetLoading.set(false);
    }
}
