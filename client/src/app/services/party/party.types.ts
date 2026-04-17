import { Message } from '@common/message';
import { GameMode, PartyId, PartyPlayer } from '@common/party';

export interface PartyContext {
    partyId: PartyId;
    gameId: string;
    gameMode: GameMode;
    expectedPlayers: number;
    debugMode: boolean;
    player: PartyPlayer;
    virtualPlayers?: PartyPlayer[];
    waitingRoomMessages?: Message[];
}
