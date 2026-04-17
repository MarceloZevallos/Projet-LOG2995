import { WaitingState, persistWaitingState } from '@app/pages/waiting-page/waiting-page.helpers';
import { buildVirtualCharacter } from '@app/pages/waiting-page/waiting-page.utils';
import { LobbyPlayer } from '@app/services/lobby/lobby-client.types';
import { PartyService } from '@app/services/party/party.service';
import { Character } from '@common/character';
import { GameMode } from '@common/party';

interface StoreWaitingStateParams {
    avatar: string;
    character?: Character;
    gameId: string;
    gameMode?: GameMode;
    gameSize?: number;
    lobbyId: string;
    maxPlayers?: number;
    name: string;
    organizer: boolean;
    players: LobbyPlayer[];
    userId: string;
}

export function storeWaitingState(params: StoreWaitingStateParams): void {
    persistWaitingState(sessionStorage, {
        lobbyId: params.lobbyId,
        userId: params.userId,
        gameId: params.gameId,
        gameMode: params.gameMode,
        maxPlayers: params.maxPlayers,
        gameSize: params.gameSize,
        name: params.name,
        avatar: params.avatar,
        character: params.character ?? undefined,
        organizer: params.organizer || isCurrentUserOrganizer(params.players, params.userId),
    } satisfies WaitingState);
}

export function buildVirtualSessionPlayers(players: LobbyPlayer[], partyService: PartyService): ReturnType<PartyService['buildSessionPlayer']>[] {
    return players
        .filter((player) => player.userId.startsWith('jv-'))
        .map((player) =>
            partyService.buildSessionPlayer({
                userId: player.userId,
                name: player.name,
                avatar: player.avatar,
                character: buildVirtualCharacter(player),
                isOrganizer: false,
                isVirtual: true,
                virtualProfile: player.virtualProfile,
                virtualBonuses: player.virtualBonuses,
            }),
        );
}

export function isCurrentUserOrganizer(players: LobbyPlayer[], userId: string): boolean {
    return players.some((player) => player.userId === userId && !!player.isOrganizer);
}
