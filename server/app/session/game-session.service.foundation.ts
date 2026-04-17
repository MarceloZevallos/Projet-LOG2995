import type { CreateSessionPayload } from '@app/gateways/game/game.gateway.types';
import { SanctuaryService } from '@app/services/sanctuary/sanctuary.service';
import { GameObjects, GridCoord } from '@common/game';
import {
    CombatPosture,
    FlagTransferRequest,
    GameMode,
    InspectInfo,
    PartyId,
    PartyPlayer,
    PartySnapshot,
    PlayerId,
    SessionState,
    TurnPhase,
} from '@common/party';
import { GameSessionService as BaseGameSessionService } from '@external/game-session.service.impl';
import {
    areCardinallyAdjacent,
    areTeammates,
    canRequestFlagTransfer,
    isSamePosition,
} from './game-session-ctf.helpers';

export type PlayerInput = Omit<PartyPlayer, 'spawn' | 'position'>;

export type LegacyCreateSessionArgs = [
    gameId: string,
    host: PlayerInput,
    spawnPoints: GridCoord[],
    grid?: number[][],
    additionalPlayers?: PlayerInput[],
];

const DEFAULT_GRID: number[][] = [];
const DEFAULT_PLAYERS: PlayerInput[] = [];

export interface CombatResolutionContext {
    previousCombatFeedbackId?: number;
    flaggedPlayerPositionsById: Map<PlayerId, GridCoord>;
}

export abstract class GameSessionServiceFoundation extends BaseGameSessionService {
    protected constructor(protected readonly sanctuaryService: SanctuaryService) {
        super();
    }

    protected nextFlagTransferRequestId = 1;
    protected readonly canRequestFlagTransfer = canRequestFlagTransfer;
    protected readonly areTeammates = areTeammates;
    protected readonly areCardinallyAdjacent = areCardinallyAdjacent;
    protected readonly isSamePosition = isSamePosition;

    createSession(payloadOrPartyId: CreateSessionPayload | PartyId, ...args: [] | LegacyCreateSessionArgs): PartySnapshot {
        if (typeof payloadOrPartyId !== 'string') {
            const payload = payloadOrPartyId;
            const createdSnapshot = super.createSession({
                ...payload,
                virtualPlayers: payload.virtualPlayers ?? DEFAULT_PLAYERS,
            });
            this.initializeSnapshot(createdSnapshot, payload.mode, payload.objects);
            return createdSnapshot;
        }

        const [gameId = '', host, spawnPoints = [], grid = DEFAULT_GRID, additionalPlayers = DEFAULT_PLAYERS] = args;
        const legacySnapshot = super.createSession({
            partyId: payloadOrPartyId,
            gameId,
            mode: GameMode.Classic,
            host,
            spawnPoints,
            sanctuaries: [],
            grid,
            virtualPlayers: additionalPlayers,
            objects: { spawn: spawnPoints },
        });
        this.initializeSnapshot(legacySnapshot, GameMode.Classic, { spawn: spawnPoints });
        return legacySnapshot;
    }

    getSnapshot(partyId: PartyId): PartySnapshot | undefined {
        return super.getSnapshot(partyId);
    }

    closeSession(partyId: PartyId): void {
        super.closeSession(partyId);
    }

    joinSession(partyId: PartyId, player: PlayerInput): PartySnapshot | undefined {
        return super.joinSession(partyId, player);
    }

    startSession(partyId: string): PartySnapshot | undefined {
        const snapshot = super.startSession(partyId);
        if (!snapshot) return undefined;

        if (snapshot.mode === GameMode.Ctf) {
            this.assignTeams(snapshot);
        } else {
            snapshot.teams = undefined;
            snapshot.players.forEach((player) => {
                player.state.team = null;
            });
        }

        return snapshot;
    }

    tickTurnState(partyId: PartyId): PartySnapshot | undefined {
        const previousSnapshot = this.getSnapshot(partyId);
        const previousTurnPlayerId = this.getCurrentTurnPlayerId(previousSnapshot);
        const combatResolutionContext = this.captureCombatResolutionContext(previousSnapshot);
        const updatedSnapshot = super.tickTurnState(partyId);
        if (!updatedSnapshot) return undefined;

        const buffTickSnapshot = this.handleBuffTick(partyId, updatedSnapshot);
        if (buffTickSnapshot) {
            return buffTickSnapshot;
        }

        this.clearExpiredFlagTransferOnTurnChange(updatedSnapshot, previousTurnPlayerId);
        this.applyCtfCombatResolutionEffects(updatedSnapshot, combatResolutionContext);
        return this.autoAcceptVirtualFlagTransfer(partyId, updatedSnapshot);
    }

    chooseCombatPosture(partyId: PartyId, playerId: PlayerId, posture: CombatPosture): PartySnapshot | undefined {
        const previousSnapshot = this.getSnapshot(partyId);
        const combatResolutionContext = this.captureCombatResolutionContext(previousSnapshot);
        const updatedSnapshot = super.chooseCombatPosture(partyId, playerId, posture);
        if (!updatedSnapshot) return undefined;

        this.applyCtfCombatResolutionEffects(updatedSnapshot, combatResolutionContext);
        return updatedSnapshot;
    }

    completeCombatRoundAnimation(partyId: PartyId, playerId: PlayerId, round: number): PartySnapshot | undefined {
        return super.completeCombatRoundAnimation(partyId, playerId, round);
    }

    toggleDebugMode(partyId: PartyId, playerId: PlayerId): PartySnapshot | undefined {
        return super.toggleDebugMode(partyId, playerId);
    }

    setPlayerActive(partyId: PartyId, playerId: PlayerId, active: boolean): PartySnapshot | undefined {
        return super.setPlayerActive(partyId, playerId, active);
    }

    requestEndTurn(partyId: PartyId, playerId: PlayerId): PartySnapshot | undefined {
        const previousSnapshot = this.getSnapshot(partyId);
        const previousTurnPlayerId = this.getCurrentTurnPlayerId(previousSnapshot);
        const updatedSnapshot = super.requestEndTurn(partyId, playerId);
        if (!updatedSnapshot) return undefined;

        this.clearExpiredFlagTransferOnTurnChange(updatedSnapshot, previousTurnPlayerId);
        return updatedSnapshot;
    }

    setInteractionAvailability(partyId: PartyId, playerId: PlayerId, canMove: boolean, canAct: boolean): PartySnapshot | undefined {
        const previousSnapshot = this.getSnapshot(partyId);
        const previousTurnPlayerId = this.getCurrentTurnPlayerId(previousSnapshot);
        const updatedSnapshot = super.setInteractionAvailability(partyId, playerId, canMove, canAct);
        if (!updatedSnapshot) return undefined;

        this.clearExpiredFlagTransferOnTurnChange(updatedSnapshot, previousTurnPlayerId);
        return updatedSnapshot;
    }

    inspectAt(partyId: PartyId, row: number, col: number): InspectInfo | undefined {
        return super.inspectAt(partyId, row, col);
    }

    leaveSession(partyId: string, playerId: string): PartySnapshot | undefined {
        const previousSnapshot = this.getSnapshot(partyId);
        const combatResolutionContext = this.captureCombatResolutionContext(previousSnapshot);
        const snapshot = super.leaveSession(partyId, playerId);
        if (!snapshot || snapshot.mode !== GameMode.Ctf) return snapshot;

        this.applyCtfCombatResolutionEffects(snapshot, combatResolutionContext);
        this.rejectPendingFlagTransfer(snapshot, playerId);
        if (this.hasEliminatedTeam(snapshot)) {
            this.finishCtfSession(snapshot, true);
        }
        return snapshot;
    }

    requestFlagTransfer(partyId: PartyId, requesterId: PlayerId, targetId: PlayerId): PartySnapshot | undefined {
        const snapshot = this.getSnapshot(partyId);
        if (!snapshot || snapshot.mode !== GameMode.Ctf) return undefined;
        if (snapshot.state !== SessionState.Started || snapshot.turn.phase !== TurnPhase.Turn) return undefined;
        if (snapshot.flagTransferRequest) return undefined;
        if (this.getCurrentTurnPlayerId(snapshot) !== requesterId) return undefined;
        if (requesterId === targetId) return undefined;

        const requester = snapshot.players.find((player) => player.attributes.id === requesterId);
        const target = snapshot.players.find((player) => player.attributes.id === targetId);
        if (!requester || !target) return undefined;
        if (!this.canRequestFlagTransfer(requester, target)) return undefined;

        requester.state.actionLeft = Math.max(0, requester.state.actionLeft - 1);
        snapshot.flagTransferRequest = this.createFlagTransferRequest(requesterId, targetId);
        return snapshot;
    }

    respondToFlagTransfer(partyId: PartyId, playerId: PlayerId, accept: boolean): PartySnapshot | undefined {
        const snapshot = this.getSnapshot(partyId);
        const sessionState = this.sessions.get(partyId);
        const request = snapshot?.flagTransferRequest;
        if (!snapshot || !request || request.targetId !== playerId) return undefined;

        if (!accept) {
            snapshot.flagTransferRequest = undefined;
            return snapshot;
        }

        const requester = snapshot.players.find((player) => player.attributes.id === request.requesterId);
        const target = snapshot.players.find((player) => player.attributes.id === request.targetId);
        if (!requester || !target) {
            snapshot.flagTransferRequest = undefined;
            return snapshot;
        }

        let holder: PartyPlayer | undefined;
        if (requester.state.carriedFlag) {
            holder = requester;
        } else if (target.state.carriedFlag) {
            holder = target;
        }
        const receiver = holder?.attributes.id === requester.attributes.id ? target : requester;
        if (!holder || !receiver) {
            snapshot.flagTransferRequest = undefined;
            return snapshot;
        }

        holder.state.carriedFlag = undefined;
        receiver.state.carriedFlag = { ...receiver.state.position };
        if (sessionState) {
            this.markFlagHolder(sessionState, receiver.attributes.id);
        }
        snapshot.flagTransferRequest = undefined;
        this.maybeFinishCtfSession(snapshot, receiver);
        return snapshot;
    }

    protected abstract initializeSnapshot(snapshot: PartySnapshot, mode: GameMode, objects: GameObjects): void;
    protected abstract assignTeams(snapshot: PartySnapshot): void;
    protected abstract getCurrentTurnPlayerId(snapshot: PartySnapshot | undefined): PlayerId | null;
    protected abstract captureCombatResolutionContext(snapshot: PartySnapshot | undefined): CombatResolutionContext | null;
    protected abstract clearExpiredFlagTransferOnTurnChange(snapshot: PartySnapshot, previousTurnPlayerId: PlayerId | null): void;
    protected abstract applyCtfCombatResolutionEffects(snapshot: PartySnapshot, context: CombatResolutionContext | null): void;
    protected abstract autoAcceptVirtualFlagTransfer(partyId: PartyId, snapshot: PartySnapshot): PartySnapshot;
    protected abstract rejectPendingFlagTransfer(snapshot: PartySnapshot, playerId: PlayerId): void;
    protected abstract hasEliminatedTeam(snapshot: PartySnapshot): boolean;
    protected abstract finishCtfSession(snapshot: PartySnapshot, endedWithoutWinner: boolean): void;
    protected abstract createFlagTransferRequest(requesterId: PlayerId, targetId: PlayerId): FlagTransferRequest;
    protected abstract maybeFinishCtfSession(snapshot: PartySnapshot, player: PartyPlayer): void;

    private handleBuffTick(partyId: PartyId, snapshot: PartySnapshot): PartySnapshot | undefined {
        if (snapshot.turn.phase !== TurnPhase.Buff) {
            return undefined;
        }

        snapshot.turn.turnRemainingSeconds = Math.max(0, snapshot.turn.turnRemainingSeconds - 1);
        if (snapshot.turn.turnRemainingSeconds > 0) {
            return snapshot;
        }

        if (snapshot.buff) {
            const buffedPlayer = snapshot.players.find((player) => player.attributes.id === snapshot.buff?.pId);
            if (buffedPlayer) {
                buffedPlayer.state.actionLeft = 1;
                const sessionState = this.sessions.get(partyId);
                const interaction = sessionState?.interactionByPlayer.get(buffedPlayer.attributes.id);
                if (sessionState && interaction) {
                    sessionState.interactionByPlayer.set(buffedPlayer.attributes.id, { ...interaction, canAct: true });
                }
            }
        }

        snapshot.buff = undefined;
        snapshot.turn.phase = TurnPhase.Turn;
        return snapshot;
    }
}
