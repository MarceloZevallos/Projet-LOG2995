import { GridCoord } from '@common/game';
import { BuffChoice, CombatPosture, EndGamePlayerSummary, EndGameStatistics, PartyId, PlayerId } from '@common/party';

export interface ExecuteAttackPayload {
    partyId: string;
    attackerId: string;
    targetId: string;
}

export interface ChooseCombatPosturePayload {
    partyId: PartyId;
    playerId: PlayerId;
    posture: CombatPosture;
}

export interface CompleteCombatRoundAnimationPayload {
    partyId: PartyId;
    playerId: PlayerId;
    round: number;
}

export interface GameEndedPayload {
    statistics?: EndGameStatistics;
    playerSummaries?: EndGamePlayerSummary[];
    winnerId: string | null;
    winnerAvatar?: string | null;
    winnerName?: string | null;
    reason: string;
    redirectInMs: number;
}

export interface MovePlayerPayload {
    partyId: PartyId;
    player: PlayerId;
    newPosition: GridCoord;
    isTeleporting?: boolean;
}

export interface ExecuteBuffPayload {
    partyId: string;
    playerId: string;
    sanctuaryPos: GridCoord;
}

export interface RequestReverseDoorPayload {
    partyId: string;
    playerId: string;
    cellPos: GridCoord;
}

export interface ChooseBuffOptionPayload {
    partyId: PartyId;
    playerId: PlayerId;
    option: BuffChoice;
    sanctuaryPos: GridCoord;
}

export interface TileUpdatedPayload {
    partyId: PartyId;
    pos: GridCoord;
    tileId: number;
}