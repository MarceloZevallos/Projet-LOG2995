import type { CreateSessionPayload, JoinSessionPayload } from '@common/game-session';
import type { GridCoord } from '@common/game';
import type { BuffChoice, CombatPosture, PartyId, PlayerId } from '@common/party';

export type { CreateSessionPayload, JoinSessionPayload };

export interface ExecuteAttackPayload {
    partyId: string;
    attackerId: string;
    targetId: string;
}

export interface ChooseCombatPosturePayload {
    partyId: string;
    playerId: string;
    posture: CombatPosture;
}

export interface ExecuteBuffPayload {
    partyId: string;
    playerId: string;
    sanctuaryPos: GridCoord;
}

export interface ChooseBuffOptionPayload {
    partyId: PartyId;
    playerId: PlayerId;
    option: BuffChoice;
    sanctuaryPos: GridCoord;
}

export interface RequestReverseDoorPayload {
    partyId: string;
    playerId: string;
    cellPos: GridCoord;
}

export interface CompleteCombatRoundAnimationPayload {
    partyId: string;
    playerId: string;
    round: number;
}

export interface EndTurnPayload {
    partyId: string;
    playerId?: string;
}

export interface SetInteractionAvailabilityPayload {
    partyId: string;
    playerId: string;
    canMove: boolean;
    canAct: boolean;
}

export interface SetPlayerActivePayload {
    partyId: string;
    playerId: string;
    active: boolean;
}

export interface LeaveSessionPayload {
    partyId: string;
    playerId: string;
}

export interface RequestInspectPayload {
    partyId: string;
    row: number;
    col: number;
}

export interface MovePlayerPayload {
    partyId: string;
    player: PlayerId;
    newPosition: GridCoord;
    isTeleporting?: boolean;
}

export interface ToggleDebugModePayload {
    partyId: string;
    playerId: string;
}

export interface PartyIdPayload {
    partyId: string;
}

export interface SocketSessionRegistration {
    partyId: string;
    playerId: string;
}

export interface RequestFlagTransferPayload {
    partyId: string;
    requesterId: string;
    targetId: string;
}

export interface RespondToFlagTransferPayload {
    partyId: string;
    playerId: string;
    accept: boolean;
}
