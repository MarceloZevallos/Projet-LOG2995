import { GridCoord, Sanctuary } from '@common/game';
import { PartyPlayer, PartySnapshot, PlayerId, TurnPhase } from '@common/party';
import { BuffType } from '@common/player';


export function sortPlayers(players: PartyPlayer[], activePlayerId: string | null): PartyPlayer[] {
    return [...players].sort((left, right) => {
        if (activePlayerId) {
            const leftIsActive = left.attributes.id === activePlayerId;
            const rightIsActive = right.attributes.id === activePlayerId;
            if (leftIsActive !== rightIsActive) return leftIsActive ? -1 : 1;
        }

        if (left.attributes.isOrganizer !== right.attributes.isOrganizer)
            return left.attributes.isOrganizer ? -1 : 1;

        if (left.state.abandoned !== right.state.abandoned)
            return left.state.abandoned ? 1 : -1;

        return left.attributes.name.localeCompare(right.attributes.name);
    });
}

export function computeInactiveSanctuaries(
    snapshotSanctuaries: PartySnapshot['sanctuaries'] | undefined,
    boardSanctuaries: Sanctuary[],
    player: PartyPlayer | undefined,
): GridCoord[] {
    const inactives = new Map<string, GridCoord>();

    const markInactive = (pos: GridCoord | undefined): void => {
        if (!pos) return;
        const key = `${pos.row} ${pos.col}`;
        if (!inactives.has(key)) inactives.set(key, pos);
    };

    (snapshotSanctuaries ?? [])
        .filter((sanct) => sanct.timeSinceUsed !== undefined && sanct.timeSinceUsed < 2)
        .forEach((sanct) => markInactive(sanct.pos));

    if (player) {
        const blocked = player.state.buff.attack.timeSinceBuffed !== undefined;
        if (blocked) {
            boardSanctuaries
                .filter((sanct) => sanct.type === BuffType.Attack)
                .forEach((sanct) => markInactive(sanct.pos));
        }
    }

    return [...inactives.values()];
}

export function shouldResetCombatChoiceSubmission(
    previousSnapshot: PartySnapshot | null,
    snapshot: PartySnapshot,
    playerId: PlayerId,
): boolean {
    const combat = snapshot.combat;
    if (snapshot.turn.phase !== TurnPhase.Combat || !combat) return true;

    const isParticipant = combat.p1Id === playerId || combat.p2Id === playerId;
    if (!isParticipant) return true;

    const hasServerSubmission = combat.p1Id === playerId ? combat.choices.p1Submitted : combat.choices.p2Submitted;
    if (hasServerSubmission) return false;

    const previousCombat = previousSnapshot?.combat;
    if (!previousCombat) return true;

    const participantsChanged = previousCombat.p1Id !== combat.p1Id || previousCombat.p2Id !== combat.p2Id;
    const roundChanged = previousCombat.combatTurn !== combat.combatTurn;

    return participantsChanged || roundChanged || !!combat.result;
}
