import { GridCoord } from '@common/game';
import { PartyPlayer } from '@common/party';

export function canRequestFlagTransfer(requester: PartyPlayer, target: PartyPlayer): boolean {
    if (requester.state.abandoned || target.state.abandoned) {
        return false;
    }
    if (isVirtualPartyPlayer(requester)) {
        return false;
    }
    if (requester.state.actionLeft <= 0) {
        return false;
    }
    if (!areTeammates(requester, target)) {
        return false;
    }
    if (!areCardinallyAdjacent(requester.state.position, target.state.position)) {
        return false;
    }

    const requesterHasFlag = !!requester.state.carriedFlag;
    const targetHasFlag = !!target.state.carriedFlag;
    return requesterHasFlag !== targetHasFlag;
}

export function areTeammates(left: PartyPlayer, right: PartyPlayer): boolean {
    return !!left.state.team && left.state.team === right.state.team;
}

export function areCardinallyAdjacent(left: GridCoord, right: GridCoord): boolean {
    const rowDiff = Math.abs(left.row - right.row);
    const colDiff = Math.abs(left.col - right.col);
    return (rowDiff === 1 && colDiff === 0) || (rowDiff === 0 && colDiff === 1);
}

export function isSamePosition(left: GridCoord | undefined, right: GridCoord): boolean {
    return !!left && left.row === right.row && left.col === right.col;
}

function isVirtualPartyPlayer(player: PartyPlayer): boolean {
    return Boolean(player.attributes.isVirtual) || player.attributes.id.startsWith('jv-');
}
