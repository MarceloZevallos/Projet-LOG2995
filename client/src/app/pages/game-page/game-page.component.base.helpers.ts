import { BuffState, CombatState, PlayerId } from '@common/party';

const COUNTDOWN_PROGRESS_MAX_PERCENT = 100;

export function toPercentage(remainingSeconds: number, totalSeconds: number): number {
    if (totalSeconds <= 0) return 0;

    const boundedRatio = Math.max(0, Math.min(1, remainingSeconds / totalSeconds));
    return Math.round(boundedRatio * COUNTDOWN_PROGRESS_MAX_PERCENT);
}

export function isPlayerCombatParticipant(combat: CombatState | undefined, playerId: PlayerId | null): boolean {
    if (!combat || !playerId) return false;
    return combat.p1Id === playerId || combat.p2Id === playerId;
}

export function shouldDisplayCombatUi(
    isCombatActive: boolean,
    isCombatParticipant: boolean,
    hasResolvingCombatState: boolean,
): boolean {
    return (isCombatActive && isCombatParticipant) || hasResolvingCombatState;
}

export function canSubmitCombatPosture(
    shouldShowCombatUi: boolean,
    hasResolvingCombatState: boolean,
    hasSubmittedCombatChoice: boolean,
    combat: CombatState | undefined,
): boolean {
    if (!shouldShowCombatUi) return false;
    if (hasResolvingCombatState) return false;
    if (hasSubmittedCombatChoice) return false;
    return !combat?.result;
}

export function isCriticalCountdownValue(remainingSeconds: number, threshold: number): boolean {
    return remainingSeconds <= threshold && remainingSeconds > 0;
}

export function isBuffPlayerId(buff: BuffState | undefined, playerId: string | null): boolean {
    if (!buff || !playerId) return false;
    return buff.pId === playerId;
}
