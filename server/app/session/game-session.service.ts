import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameObjects, GridCoord } from '@common/game';
import {
    FlagTransferRequest,
    GameMode,
    PartyPlayer,
    PartySnapshot,
    PlayerId,
    SessionState,
    TeamName,
    TurnPhase,
} from '@common/party';
import { Injectable } from '@nestjs/common';
import { CombatResolutionContext } from './game-session.service.foundation';
import { GameSessionServiceGameplay } from './game-session.service.gameplay';
import { InteractionState, SessionEntry } from './game-session.types';

const TEAM_NAMES: TeamName[] = [TeamName.TheOlympians, TeamName.TheTitans];
const SHUFFLE_MIDPOINT = 0.5;

@Injectable()
export class GameSessionService extends GameSessionServiceGameplay {
    declare protected readonly sanctuaryService: SanctuaryService;

    constructor(sanctuaryService: SanctuaryService) {
        super(sanctuaryService);
        this.sanctuaryService = sanctuaryService;
    }

    protected initializeSnapshot(snapshot: PartySnapshot, mode: GameMode, objects: GameObjects): void {
        snapshot.mode = mode;
        snapshot.flag = mode === GameMode.Ctf && objects.flag?.[0] ? { ...objects.flag[0] } : undefined;
        snapshot.objects = {
            spawn: objects.spawn.map((coord) => ({ ...coord })),
            flag: objects.flag?.map((coord) => ({ ...coord })),
            attackSanctuaries: objects.attackSanctuaries?.map((coord) => ({ ...coord })),
            healthSanctuaries: objects.healthSanctuaries?.map((coord) => ({ ...coord })),
        };
        snapshot.flagTransferRequest = undefined;
        if (mode !== GameMode.Ctf) {
            snapshot.teams = undefined;
        }
    }

    protected assignTeams(snapshot: PartySnapshot): void {
        const shuffledPlayers = [...snapshot.players].sort(() => Math.random() - SHUFFLE_MIDPOINT);
        const splitIndex = Math.ceil(shuffledPlayers.length / 2);
        const teamAPlayers = shuffledPlayers.slice(0, splitIndex);
        const teamBPlayers = shuffledPlayers.slice(splitIndex);

        teamAPlayers.forEach((player) => {
            player.state.team = TEAM_NAMES[0];
        });
        teamBPlayers.forEach((player) => {
            player.state.team = TEAM_NAMES[1];
        });

        snapshot.teams = [
            { name: TEAM_NAMES[0], players: teamAPlayers },
            { name: TEAM_NAMES[1], players: teamBPlayers },
        ];
    }

    protected getCurrentTurnPlayerId(snapshot: PartySnapshot | undefined): PlayerId | null {
        if (!snapshot) return null;
        return snapshot.turn.order[snapshot.turn.currentIndex] ?? null;
    }

    protected captureCombatResolutionContext(snapshot: PartySnapshot | undefined): CombatResolutionContext | null {
        if (!snapshot || snapshot.mode !== GameMode.Ctf || !snapshot.combat) return null;

        const flaggedPlayerPositionsById = new Map<PlayerId, GridCoord>();
        for (const player of snapshot.players) {
            if (!player.state.carriedFlag) continue;
            flaggedPlayerPositionsById.set(player.attributes.id, { ...player.state.position });
        }

        return {
            previousCombatFeedbackId: snapshot.combatFeedback?.id,
            flaggedPlayerPositionsById,
        };
    }

    protected clearExpiredFlagTransferOnTurnChange(snapshot: PartySnapshot, previousTurnPlayerId: PlayerId | null): void {
        if (snapshot.mode !== GameMode.Ctf || !previousTurnPlayerId) return;

        const currentTurnPlayerId = this.getCurrentTurnPlayerId(snapshot);
        if (currentTurnPlayerId !== previousTurnPlayerId) {
            this.clearExpiredFlagTransferRequest(snapshot, previousTurnPlayerId);
        }
    }

    protected applyCtfCombatResolutionEffects(snapshot: PartySnapshot, context: CombatResolutionContext | null): void {
        if (!context || snapshot.mode !== GameMode.Ctf) return;

        const combatFeedback = snapshot.combatFeedback;
        if (!combatFeedback || combatFeedback.id === context.previousCombatFeedbackId) return;

        const loserId = combatFeedback.result.loserId;
        if (!loserId) return;

        const dropPosition = context.flaggedPlayerPositionsById.get(loserId);
        if (!dropPosition) return;

        const loser = snapshot.players.find((player) => player.attributes.id === loserId);
        if (!loser) return;

        loser.state.carriedFlag = undefined;
        snapshot.flag = { ...dropPosition };
    }

    protected autoAcceptVirtualFlagTransfer(partyId: string, snapshot: PartySnapshot): PartySnapshot {
        const request = snapshot.flagTransferRequest;
        if (snapshot.mode !== GameMode.Ctf || !request) {
            return snapshot;
        }

        const target = snapshot.players.find((player) => player.attributes.id === request.targetId);
        if (!this.isVirtualPartyPlayer(target)) {
            return snapshot;
        }

        return this.respondToFlagTransfer(partyId, target.attributes.id, true) ?? snapshot;
    }

    protected rejectPendingFlagTransfer(snapshot: PartySnapshot, playerId: PlayerId): void {
        const request = snapshot.flagTransferRequest;
        if (!request) return;
        if (request.requesterId === playerId || request.targetId === playerId) {
            snapshot.flagTransferRequest = undefined;
        }
    }

    protected hasEliminatedTeam(snapshot: PartySnapshot): boolean {
        const teams = snapshot.teams ?? [];
        if (teams.length < 2) return false;

        return teams.some((team) => !snapshot.players.some((player) => player.state.team === team.name && !player.state.abandoned));
    }

    protected finishCtfSession(snapshot: PartySnapshot, endedWithoutWinner: boolean): void {
        snapshot.endedWithoutWinner = endedWithoutWinner;
        snapshot.state = SessionState.Finished;
        snapshot.turn.phase = TurnPhase.Ended;
        snapshot.flagTransferRequest = undefined;
    }

    protected createFlagTransferRequest(requesterId: PlayerId, targetId: PlayerId): FlagTransferRequest {
        return {
            id: this.nextFlagTransferRequestId++,
            requesterId,
            targetId,
        };
    }

    protected maybeFinishCtfSession(snapshot: PartySnapshot, player: PartyPlayer): void {
        if (!this.isCtfWinner(player)) return;
        this.finishCtfSession(snapshot, false);
    }

    protected isCtfWinner(player: PartyPlayer): boolean {
        return !!player.state.carriedFlag && this.isSamePosition(player.state.position, player.state.spawn);
    }

    protected getDoorReverseContext(
        sessionState: SessionEntry,
        playerId: string,
    ): { snapshot: PartySnapshot; player: PartyPlayer; interaction: InteractionState } | null {
        const { snapshot, interactionByPlayer } = sessionState;

        if (snapshot.state !== SessionState.Started || snapshot.turn.phase !== TurnPhase.Turn || snapshot.combat) {
            return null;
        }

        const currentPlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        if (currentPlayerId !== playerId) {
            return null;
        }

        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player || player.state.abandoned) {
            return null;
        }

        const interaction = interactionByPlayer.get(playerId);
        if (!interaction || !interaction.canAct || player.state.actionLeft <= 0) {
            return null;
        }

        return { snapshot, player, interaction };
    }

    private clearExpiredFlagTransferRequest(snapshot: PartySnapshot, playerId: PlayerId): void {
        const request = snapshot.flagTransferRequest;
        if (!request) return;
        if (request.requesterId === playerId) {
            snapshot.flagTransferRequest = undefined;
        }
    }

    private isVirtualPartyPlayer(player: PartyPlayer | undefined): boolean {
        if (!player) {
            return false;
        }

        return Boolean(player.attributes.isVirtual) || player.attributes.id.startsWith('jv-');
    }
}
