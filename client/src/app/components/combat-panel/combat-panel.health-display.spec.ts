import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
    CharacterAnimationKey,
    CharacterAnimationSet,
} from '@app/services/animation/character-animation-manager.types';
import { CharacterAnimationManagerService } from '@app/services/animation/character-animation-manager.service';
import { AnimationPreloadService } from '@app/services/animation/animation-preload.service';
import { CombatPosture, CombatState, PartyPlayer } from '@common/party';
import { CombatPanelComponent } from './combat-panel.component';

describe('CombatPanelComponent health display', () => {
    let component: CombatPanelComponent;
    let fixture: ComponentFixture<CombatPanelComponent>;
    let characterAnimationManagerSpy: jasmine.SpyObj<CharacterAnimationManagerService>;
    let animationPreloadServiceSpy: jasmine.SpyObj<AnimationPreloadService>;

    beforeEach(async () => {
        characterAnimationManagerSpy = jasmine.createSpyObj<CharacterAnimationManagerService>('CharacterAnimationManagerService', [
            'getAnimationsForPlayer',
            'shouldMirrorAnimationForSide',
            'shouldPreserveForegroundGreens',
        ]);
        characterAnimationManagerSpy.getAnimationsForPlayer.and.callFake((player?: PartyPlayer) => createAnimationSet(player?.attributes.avatar));
        characterAnimationManagerSpy.shouldMirrorAnimationForSide.and.callFake(
            (avatarPath: string | null | undefined, animation: CharacterAnimationKey, side: 'left' | 'right') => {
                const avatarName = extractAvatarName(avatarPath);
                const shouldInvertAttack = ['artemis', 'hera', 'zeus'].includes(avatarName) && animation === 'attack';
                return shouldInvertAttack ? side === 'right' : side === 'left';
            },
        );
        characterAnimationManagerSpy.shouldPreserveForegroundGreens.and.callFake(
            (avatarPath: string | null | undefined) => extractAvatarName(avatarPath) === 'artemis',
        );

        animationPreloadServiceSpy = jasmine.createSpyObj<AnimationPreloadService>('AnimationPreloadService', [
            'acquireAnimationVideo',
            'releaseAnimationVideo',
        ]);
        animationPreloadServiceSpy.acquireAnimationVideo.and.returnValue(Promise.resolve(null));

        await TestBed.configureTestingModule({
            imports: [CombatPanelComponent],
            providers: [
                { provide: AnimationPreloadService, useValue: animationPreloadServiceSpy },
                { provide: CharacterAnimationManagerService, useValue: characterAnimationManagerSpy },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CombatPanelComponent);
        component = fixture.componentInstance;
        component.combat = createCombatState();
        component.currentPlayer = createPlayer({ health: 4, maxHealth: 4, name: 'Ares' });
        component.opponent = createPlayer({ health: 3, id: 'p2', maxHealth: 5, name: 'Athena' });
        component.currentPlayerId = 'p1';

        spyOn(component as unknown as { initializeCombatScene: () => Promise<void> }, 'initializeCombatScene').and.returnValue(Promise.resolve());
    });

    it('should render both fighters health from the current combat state', () => {
        fixture.detectChanges();

        expect(readHealthBadges(fixture)).toEqual(['PV 4/4', 'PV 3/5']);
    });

    it('should update the rendered health badges when the fighters lose health', () => {
        fixture.detectChanges();

        fixture.componentRef.setInput('currentPlayer', createPlayer({ health: 0, maxHealth: 6, name: 'Ares' }));
        fixture.componentRef.setInput('opponent', createPlayer({ health: 1, id: 'p2', maxHealth: 6, name: 'Athena' }));
        fixture.detectChanges();

        expect(readHealthBadges(fixture)).toEqual(['PV 0/6', 'PV 1/6']);
    });

    it('should fall back to zero health when the participants are unavailable', () => {
        component.currentPlayer = undefined;
        component.opponent = undefined;

        fixture.detectChanges();

        expect(readHealthBadges(fixture)).toEqual(['PV 0/0', 'PV 0/0']);
    });

    it('should keep displaying a knockout state after the combat result is resolved', () => {
        component.combat = createCombatState({ winnerId: 'p2', loserId: 'p1', endedByAbandon: false });
        component.currentPlayer = createPlayer({ health: 0, maxHealth: 6, name: 'Ares' });
        component.opponent = createPlayer({ health: 2, id: 'p2', maxHealth: 6, name: 'Athena' });

        fixture.detectChanges();

        expect(readHealthBadges(fixture)).toEqual(['PV 0/6', 'PV 2/6']);
    });
});

function readHealthBadges(fixture: ComponentFixture<CombatPanelComponent>): string[] {
    const hostElement = fixture.nativeElement as HTMLElement;
    return [...hostElement.querySelectorAll('.combat-scene__health')].map((element) => element.textContent?.replace(/\s+/g, ' ').trim() ?? '');
}

function createCombatState(result?: CombatState['result']): CombatState {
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

function createPlayer({
    health,
    id = 'p1',
    maxHealth,
    name,
}: {
    health: number;
    id?: string;
    maxHealth: number;
    name: string;
}): PartyPlayer {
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
                maxHealth,
                speed: 4,
            },
        },
        state: {
            abandoned: false,
            actionLeft: 1,
            active: false,
            carriedFlag: undefined,
            health,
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

function createAnimationSet(avatarPath?: string | null): CharacterAnimationSet {
    const avatarName = extractAvatarName(avatarPath);
    const animationSets: Record<string, CharacterAnimationSet> = {
        aphrodite: {
            attack: 'assets/animations/aphrodite/Attack.webm',
            hurt: 'assets/animations/aphrodite/Hurt.webm',
            idle: 'assets/animations/aphrodite/Idle.webm',
            ko: 'assets/animations/aphrodite/KO.webm',
            victory: 'assets/animations/aphrodite/Celebration.webm',
        },
        ares: {
            attack: 'assets/animations/ares/Attack.webm',
            hurt: 'assets/animations/ares/Hurt.webm',
            idle: 'assets/animations/ares/Idle.webm',
            ko: 'assets/animations/ares/KOed.webm',
            victory: 'assets/animations/ares/victory.webm',
        },
        athena: {
            attack: 'assets/animations/athena/attack.webm',
            hurt: 'assets/animations/athena/hurt.webm',
            idle: 'assets/animations/athena/idle.webm',
            ko: 'assets/animations/athena/KO.webm',
            victory: 'assets/animations/athena/celebration.webm',
        },
    };

    return animationSets[avatarName] ?? animationSets.ares;
}

function extractAvatarName(avatarPath?: string | null): string {
    return avatarPath?.split('/').pop()?.replace(/\.[^/.]+$/, '').toLowerCase() ?? '';
}
