import { CombatFeedback, PlayerId } from '@common/party';

export function isCombatFeedbackParticipant(feedback: CombatFeedback, playerId: PlayerId): boolean {
    return feedback.p1Id === playerId || feedback.p2Id === playerId;
}

export function getCombatFeedbackTitle(feedback: CombatFeedback, playerId: PlayerId): string {
    const winnerId = feedback.result.winnerId;
    if (winnerId === null) return 'Egalite';
    return winnerId === playerId ? 'Victoire' : 'Defaite';
}

export function getCombatFeedbackMessage(feedback: CombatFeedback, playerId: PlayerId): string {
    if (feedback.result.winnerId === null) {
        return 'Le combat se termine sans vainqueur.';
    }

    if (feedback.result.endedByAbandon) {
        return feedback.result.winnerId === playerId
            ? 'Votre adversaire a abandonne le combat.'
            : 'Le combat est perdu par abandon.';
    }

    return feedback.result.winnerId === playerId
        ? 'Vous remportez le combat.'
        : 'Vous perdez le combat.';
}
