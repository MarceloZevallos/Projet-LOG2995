import { PartyPlayer, PartySnapshot } from '@common/party';

export interface GameGatewaySessionApi {
    createSession(payload: unknown): PartySnapshot;
    joinSession(partyId: string, player: unknown): PartySnapshot | undefined;
    executeBuff(partyId: string, playerId: string, sanctuaryPos: unknown): PartySnapshot | undefined;
    chooseBuffOption(partyId: string, playerId: string, option: unknown): PartySnapshot | undefined;
    executeAttack(partyId: string, attackerId: string, targetId: string): PartySnapshot | undefined;
    chooseCombatPosture(partyId: string, playerId: string, posture: unknown): PartySnapshot | undefined;
    completeCombatRoundAnimation(partyId: string, playerId: string, round: number): PartySnapshot | undefined;
    toggleDebugMode(partyId: string, playerId: string): PartySnapshot | undefined;
    setPlayerActive(partyId: string, playerId: string, active: boolean): PartySnapshot | undefined;
    requestEndTurn(partyId: string, playerId: string): PartySnapshot | undefined;
    reverseDoor(partyId: string, playerId: string, cellPos: unknown): PartySnapshot | undefined;
    getTileType(partyId: string, cellPos: unknown): number | undefined;
    getSnapshot(partyId: string): PartySnapshot | undefined;
    inspectAt(partyId: string, row: number, col: number): unknown;
    movePlayer(partyId: string, playerId: string, newPosition: unknown, isTeleporting: boolean): PartySnapshot | undefined;
    requestFlagTransfer(partyId: string, requesterId: string, targetId: string): PartySnapshot | undefined;
    respondToFlagTransfer(partyId: string, playerId: string, accept: boolean): PartySnapshot | undefined;
    tickTurnState(partyId: string): PartySnapshot | undefined;
    drainPendingTileUpdates(partyId: string): { row: number; col: number }[];
    getWinner(partyId: string): PartyPlayer | undefined;
    getEndGameSessionMetrics(partyId: string): {
        doorsApplicable: boolean;
        doorsManipulatedPercentage: number;
        flagHoldersApplicable: boolean;
        flagHoldersCount: number;
        sanctuariesApplicable: boolean;
        sanctuariesUsedPercentage: number;
        tilesVisitedPercentage: number;
    };
    closeSession(partyId: string): void;
    leaveSession(partyId: string, playerId: string): PartySnapshot | undefined;
    setInteractionAvailability(partyId: string, playerId: string, canMove: boolean, canAct: boolean): PartySnapshot | undefined;
    startSession(partyId: string): PartySnapshot | undefined;
}
