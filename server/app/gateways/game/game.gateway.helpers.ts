import { EndGamePlayerSummary, EndGameStatistics, GameMode, PartyPlayer, PartySnapshot } from '@common/party';

interface EndGameGlobalOverrides {
    doorsApplicable?: boolean;
    doorsManipulatedPercentage?: number;
    flagHoldersApplicable?: boolean;
    flagHoldersCount?: number;
    sanctuariesApplicable?: boolean;
    sanctuariesUsedPercentage?: number;
    tilesVisitedPercentage?: number;
}

export function buildRealtimeStateSignature(snapshot: PartySnapshot | undefined): string {
    if (!snapshot) {
        return 'missing';
    }

    return JSON.stringify({
        state: snapshot.state,
        debugMode: snapshot.debugMode,
        endedWithoutWinner: snapshot.endedWithoutWinner ?? false,
        turn: {
            phase: snapshot.turn.phase,
            currentIndex: snapshot.turn.currentIndex,
        },
        combat: snapshot.combat
            ? {
                p1Id: snapshot.combat.p1Id,
                p2Id: snapshot.combat.p2Id,
                initiatorId: snapshot.combat.initiatorId,
                combatTurn: snapshot.combat.combatTurn,
                posture: snapshot.combat.posture,
                choices: snapshot.combat.choices,
                lastRound: snapshot.combat.lastRound?.round ?? null,
                result: snapshot.combat.result ?? null,
            }
            : null,
        players: snapshot.players.map((player) => ({
            id: player.attributes.id,
            position: player.state.position,
            health: player.state.health,
            movementLeft: player.state.movementLeft,
            actionLeft: player.state.actionLeft,
            victories: player.state.victories,
            active: player.state.active,
            abandoned: player.state.abandoned ?? false,
        })),
    });
}

export function buildEndGamePlayerSummaries(snapshot: PartySnapshot): EndGamePlayerSummary[] {
    return [...snapshot.players]
        .map((player) => ({
            avatar: player.attributes.avatar,
            defeats: player.state.defeats ?? 0,
            id: player.attributes.id,
            name: player.attributes.name,
            totalHealthDealt: player.state.totalHealthDealt ?? 0,
            totalHealthLost: player.state.totalHealthLost ?? 0,
            victories: player.state.victories,
            visitedTilesPercentage: player.state.visitedTilesPercentage ?? 0,
        }))
        .sort((left, right) => {
            const victoryDiff = right.victories - left.victories;
            if (victoryDiff !== 0) return victoryDiff;

            const damageDiff = right.totalHealthDealt - left.totalHealthDealt;
            if (damageDiff !== 0) return damageDiff;

            return left.name.localeCompare(right.name);
        });
}

export function buildEndGameStatistics(
    snapshot: PartySnapshot,
    gameDurationSeconds: number,
    totalTurns: number = 0,
    overrides?: EndGameGlobalOverrides,
): EndGameStatistics {
    const players = [...snapshot.players].map((player) => {
        const victories = player.state.victories ?? 0;
        const defeats = player.state.defeats ?? 0;
        return {
            id: player.attributes.id,
            name: player.attributes.name,
            avatar: player.attributes.avatar,
            combats: victories + defeats,
            victories,
            defeats,
            hpLost: player.state.totalHealthLost ?? 0,
            hpDealt: player.state.totalHealthDealt ?? 0,
            tilesVisitedPercentage: player.state.visitedTilesPercentage ?? 0,
            abandoned: Boolean(player.state.abandoned),
        };
    });

    const globalTilesVisitedPercentage = players.length > 0
        ? Math.max(...players.map((player) => player.tilesVisitedPercentage))
        : 0;

    return {
        players,
        global: {
            gameDurationSeconds: Math.max(0, Math.floor(gameDurationSeconds)),
            totalTurns: Math.max(0, totalTurns),
            tilesVisitedPercentage: overrides?.tilesVisitedPercentage ?? globalTilesVisitedPercentage,
            doorsManipulatedPercentage: overrides?.doorsManipulatedPercentage ?? 0,
            sanctuariesUsedPercentage: overrides?.sanctuariesUsedPercentage ?? 0,
            flagHoldersCount: overrides?.flagHoldersCount ?? 0,
            doorsApplicable: overrides?.doorsApplicable,
            sanctuariesApplicable: overrides?.sanctuariesApplicable,
            flagHoldersApplicable: overrides?.flagHoldersApplicable,
        },
    };
}

export function getEndGameReason(snapshot: PartySnapshot, winner: PartyPlayer | undefined): string {
    const organizerAbandoned = snapshot.players.some((player) => player.attributes.isOrganizer && player.state.abandoned);
    if (organizerAbandoned) {
        return "La partie est terminee car l'organisateur a quitte la partie.";
    }

    if (snapshot.endedWithoutWinner) {
        if (snapshot.mode === GameMode.Ctf) {
            return "La partie est annulee parce qu'une equipe n'a plus de joueurs actifs.";
        }
        return 'La partie est terminee sans gagnant.';
    }

    if (winner) {
        if (snapshot.mode === GameMode.Ctf && winner.state.team) {
            return `L'equipe ${winner.state.team} gagne: ${winner.attributes.name} a ramene le drapeau jusqu'a son point de depart.`;
        }
        return `${winner.attributes.name} gagne la partie avec ${winner.state.victories} victoires.`;
    }

    return 'La partie est terminee.';
}
