export const LEGACY_LOCAL_GAME_ID = '698d4f5bf9fd8b6f2bdf9788';
export const LEGACY_LOCAL_PARTY_ID = 'Party-1';
export const COMBAT_NOTIFICATION_DURATION_MS = 3000;
export const CRITICAL_COUNTDOWN_THRESHOLD_SECONDS = 5;
export const GRID_WALKING_ANIMATION_DURATION_MS = 450;
export const TURN_DURATION_SECONDS = 30;
export const PRE_TURN_DURATION_SECONDS = 3;
export const COMBAT_DURATION_SECONDS = 10;


export interface CombatNotification {
    feedbackId: number;
    title: string;
    message: string;
}

export type PlayerPanelTab = 'character' | 'players';