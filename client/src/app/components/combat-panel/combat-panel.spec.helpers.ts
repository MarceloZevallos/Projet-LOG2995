import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import {
    CombatPosture,
    CombatRoundPlayerResult,
    CombatState,
    PartyPlayer,
} from '@common/party';
import { CombatPanelComponent } from './combat-panel.component';

export const OPAQUE_ALPHA = 255;
const DARK_GREEN_CLOTHING_RED = 70;
const DARK_GREEN_CLOTHING_GREEN = 110;
const DARK_GREEN_CLOTHING_BLUE = 40;
const BRIGHT_GREEN_SCREEN_RED = 20;
const BRIGHT_GREEN_SCREEN_GREEN = 220;
const BRIGHT_GREEN_SCREEN_BLUE = 20;
const COMPRESSED_GREEN_SCREEN_RED = 110;
const COMPRESSED_GREEN_SCREEN_GREEN = 210;
const COMPRESSED_GREEN_SCREEN_BLUE = 70;
const ARTEMIS_GREEN_CLOTHING_RED = 92;
const ARTEMIS_GREEN_CLOTHING_GREEN = 160;
const ARTEMIS_GREEN_CLOTHING_BLUE = 78;
const POSEIDON_GREEN_CLOTHING_RED = 86;
const POSEIDON_GREEN_CLOTHING_GREEN = 154;
const POSEIDON_GREEN_CLOTHING_BLUE = 88;

export const DARK_GREEN_CLOTHING_PIXEL = [DARK_GREEN_CLOTHING_RED, DARK_GREEN_CLOTHING_GREEN, DARK_GREEN_CLOTHING_BLUE, OPAQUE_ALPHA];
export const BRIGHT_GREEN_SCREEN_PIXEL = [BRIGHT_GREEN_SCREEN_RED, BRIGHT_GREEN_SCREEN_GREEN, BRIGHT_GREEN_SCREEN_BLUE, OPAQUE_ALPHA];
export const COMPRESSED_GREEN_SCREEN_PIXEL = [
    COMPRESSED_GREEN_SCREEN_RED,
    COMPRESSED_GREEN_SCREEN_GREEN,
    COMPRESSED_GREEN_SCREEN_BLUE,
    OPAQUE_ALPHA,
];
export const ARTEMIS_GREEN_CLOTHING_PIXEL = [ARTEMIS_GREEN_CLOTHING_RED, ARTEMIS_GREEN_CLOTHING_GREEN, ARTEMIS_GREEN_CLOTHING_BLUE, OPAQUE_ALPHA];
export const POSEIDON_GREEN_CLOTHING_PIXEL = [
    POSEIDON_GREEN_CLOTHING_RED,
    POSEIDON_GREEN_CLOTHING_GREEN,
    POSEIDON_GREEN_CLOTHING_BLUE,
    OPAQUE_ALPHA,
];

export interface CombatPanelTestContext {
    animationPreloadServiceSpy: jasmine.SpyObj<AnimationPreloadService>;
    component: CombatPanelComponent;
    fixture: ComponentFixture<CombatPanelComponent>;
}

export async function setupCombatPanelTest(): Promise<CombatPanelTestContext> {
    const animationPreloadServiceSpy = jasmine.createSpyObj<AnimationPreloadService>('AnimationPreloadService', [
        'acquireAnimationVideo',
        'releaseAnimationVideo',
    ]);
    animationPreloadServiceSpy.acquireAnimationVideo.and.returnValue(Promise.resolve(null));

    await TestBed.configureTestingModule({
        imports: [CombatPanelComponent],
        providers: [{ provide: AnimationPreloadService, useValue: animationPreloadServiceSpy }],
    }).compileComponents();

    const fixture = TestBed.createComponent(CombatPanelComponent);
    const component = fixture.componentInstance;
    component.combat = createCombatState();
    component.currentPlayer = createPlayer('Ares');
    component.opponent = createPlayer('Aphrodite', 'p2');
    component.currentPlayerId = 'p1';

    return { animationPreloadServiceSpy, component, fixture };
}

export function createCombatState(result?: CombatState['result']): CombatState {
    return {
        p1Id: 'p1',
        p2Id: 'p2',
        initiatorId: 'p1',
        combatTurn: 1,
        remainingSeconds: 10,
        posture: {
            p1: CombatPosture.None,
            p2: CombatPosture.None,
        },
        choices: {
            p1Submitted: false,
            p2Submitted: false,
        },
        result,
    };
}

export function createRoundResult(
    playerId: string,
    posture: CombatPosture,
    damageDealt: number,
    damageReceived: number,
): CombatRoundPlayerResult {
    return {
        attack: {
            base: 1,
            dice: 1,
            penalty: 0,
            postureBonus: 0,
            total: 2,
        },
        attackDelta: damageDealt,
        damageDealt,
        damageReceived,
        defense: {
            base: 1,
            dice: 1,
            penalty: 0,
            postureBonus: 0,
            total: 2,
        },
        playerId,
        posture,
        remainingHealth: 5,
    };
}

export function createPlayer(name: string, id = 'p1'): PartyPlayer {
    return {
        attributes: {
            avatar: `assets/avatars/${name}.png`,
            dice: {
                attack: 'D4',
                defense: 'D6',
            },
            id,
            initialSpawn: { row: 0, col: 0 },
            isOrganizer: false,
            name,
            stats: {
                attack: 4,
                defense: 4,
                maxHealth: 4,
                speed: 4,
            },
        },
        state: {
            abandoned: false,
            actionLeft: 1,
            active: false,
            carriedFlag: undefined,
            health: 4,
            movementLeft: 4,
            position: { row: 0, col: 0 },
            spawn: { row: 0, col: 0 },
            team: null,
            victories: 0,
            buff: {
                attack: {},
                health: {},
            },
        },
    };
}
