import { Lobby } from '@app/services/lobby/lobby.types';
import { JoinableGame } from '@common/joinable-game';

export function mergeSelectedAvatars(...avatarGroups: JoinableGame['selectedAvatars'][]): JoinableGame['selectedAvatars'] {
    const mergedSelections = new Map<string, JoinableGame['selectedAvatars'][number]>();

    for (const avatarGroup of avatarGroups) {
        for (const selection of avatarGroup) {
            if (!selection?.socketId || !selection.avatar) {
                continue;
            }

            mergedSelections.set(`${selection.socketId}:${selection.avatar}`, selection);
        }
    }

    return [...mergedSelections.values()];
}

export function getVirtualSelectedAvatars(lobby?: Lobby): JoinableGame['selectedAvatars'] {
    if (!lobby) {
        return [];
    }

    return lobby.players
        .filter((player) => isVirtualLobbyPlayer(player) && typeof player.avatar === 'string' && player.avatar.length > 0)
        .map((player) => ({ socketId: player.socketId, avatar: player.avatar as string }));
}

export function replaceSocketId(socketIds: string[], previousSocketId: string, nextSocketId: string): string[] {
    return [...new Set(socketIds.map((socketId) => socketId === previousSocketId ? nextSocketId : socketId))];
}

export function replaceAvatarSocketId<T extends { socketId: string; avatar: string }>(
    avatarStates: T[],
    previousSocketId: string,
    nextSocketId: string,
): T[] {
    const dedupedStates = new Map<string, T>();

    for (const avatarState of avatarStates) {
        const normalizedState = avatarState.socketId === previousSocketId
            ? { ...avatarState, socketId: nextSocketId }
            : avatarState;
        dedupedStates.set(`${normalizedState.socketId}:${normalizedState.avatar}`, normalizedState);
    }

    return [...dedupedStates.values()];
}

function isVirtualLobbyPlayer(player: Lobby['players'][number] | undefined): boolean {
    if (!player) {
        return false;
    }

    return hasVirtualUserId(player) || hasVirtualProfile(player);
}

function hasVirtualUserId(player: Lobby['players'][number]): boolean {
    return typeof player.userId === 'string' && player.userId.startsWith('jv-');
}

function hasVirtualProfile(player: Lobby['players'][number]): boolean {
    return Boolean(player.virtualProfile);
}
