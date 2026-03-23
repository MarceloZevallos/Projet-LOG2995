import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CombatPosture, CombatResult, CombatRoundPlayerResult, CombatState } from '@common/party';
import { CombatPanelComponent } from './combat-panel';

describe('CombatPanelComponent', () => {
    let component: CombatPanelComponent;
    let fixture: ComponentFixture<CombatPanelComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CombatPanelComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(CombatPanelComponent);
        component = fixture.componentInstance;
        component.combat = createCombatState();
        component.currentPlayer = createPlayer('Ares');
        component.opponent = createPlayer('Aphrodite', 'p2');
        component.currentPlayerId = 'p1';
    });

    it('should create', () => {
        fixture.detectChanges();
        expect(component).toBeTruthy();
    });

    it('should emit a posture when the player can still choose', () => {
        component.canChoosePosture = true;
        const emitSpy = spyOn(component.postureSelected, 'emit');

        component.choosePosture(CombatPosture.Offensive);

        expect(emitSpy).toHaveBeenCalledWith(CombatPosture.Offensive);
    });

    it('should expose the correct result label for the current player', () => {
        component.combat = createCombatState({ winnerId: 'p1', loserId: 'p2', endedByAbandon: false });

        expect(component.resultLabel).toBe('Victoire');
    });

    it('should mark the timer as critical when five seconds or less remain', () => {
        component.combat = createCombatState();
        component.combat.remainingSeconds = 5;

        expect(component.remainingSecondsLabel).toBe('5s');
        expect(component.isTimerCritical).toBeTrue();
    });

    it('should freeze the displayed timer while an animation is running', () => {
        const privateApi = component as unknown as {
            freezeTimerDisplay: () => void;
            releaseTimerDisplay: () => void;
        };
        component.combat = createCombatState();
        component.combat.remainingSeconds = 9;

        privateApi.freezeTimerDisplay();
        component.combat.remainingSeconds = 4;

        expect(component.remainingSecondsLabel).toBe('9s');
        expect(component.isTimerCritical).toBeFalse();

        privateApi.releaseTimerDisplay();

        expect(component.remainingSecondsLabel).toBe('4s');
        expect(component.isTimerCritical).toBeTrue();
    });

    it('should expose the idle animation used in the combat scene', () => {
        expect(component.idleAnimationPath).toBe('assets/animations/ares/Idle.webm');
    });

    it('should resolve the opponent animation pack from the opponent avatar', () => {
        const privateApi = component as unknown as {
            getAnimationSetForSide: (side: 'left' | 'right') => { idle: string };
        };

        expect(privateApi.getAnimationSetForSide('right').idle).toBe('assets/animations/aphrodite/Idle.webm');
    });

    it('should show the selected avatar fallback when the animation file cannot be loaded', async () => {
        const privateApi = component as unknown as {
            isAvatarFallbackVisible: (side: 'left' | 'right') => boolean;
            setNamedAnimation: (
                fighter: { canvas: HTMLCanvasElement; side: 'left' | 'right'; video: HTMLVideoElement },
                animation: string,
                shouldLoop: boolean,
            ) => Promise<void>;
            loadAnimation: () => Promise<boolean>;
        };
        const rightFighter = {
            canvas: document.createElement('canvas'),
            side: 'right' as const,
            video: document.createElement('video'),
        };
        spyOn(privateApi, 'loadAnimation').and.returnValue(Promise.resolve(false));

        await privateApi.setNamedAnimation(rightFighter, 'idle', true);

        expect(privateApi.isAvatarFallbackVisible('right')).toBeTrue();
    });

    it('should refresh idle animations when the current combat participants change after scene initialization', async () => {
        const privateApi = component as unknown as {
            getFighter: (side: 'left' | 'right') => unknown;
            isSceneReady: boolean;
            setNamedAnimation: (fighter: unknown, animation: string, shouldLoop: boolean) => Promise<void>;
        };
        const leftFighter = {
            canvas: document.createElement('canvas'),
            side: 'left',
            video: document.createElement('video'),
        };
        const rightFighter = {
            canvas: document.createElement('canvas'),
            side: 'right',
            video: document.createElement('video'),
        };
        privateApi.isSceneReady = true;
        component.currentPlayer = createPlayer('Aphrodite');
        component.opponent = createPlayer('Ares', 'p2');
        spyOn(privateApi, 'getFighter').and.callFake((side) => side === 'left' ? leftFighter : rightFighter);
        const setNamedAnimationSpy = spyOn(privateApi, 'setNamedAnimation').and.returnValue(Promise.resolve());

        component.ngOnChanges({
            currentPlayer: new SimpleChange(undefined, component.currentPlayer, false),
            opponent: new SimpleChange(undefined, component.opponent, false),
        });

        await Promise.resolve();

        expect(setNamedAnimationSpy).toHaveBeenCalledWith(leftFighter, 'idle', true);
        expect(setNamedAnimationSpy).toHaveBeenCalledWith(rightFighter, 'idle', true);
    });

    it('should animate only the offensive side against a defensive side for a resolved round', async () => {
        const privateApi = component as unknown as {
            getFighter: (side: 'left' | 'right') => unknown;
            playAttackExchange: (attacker: unknown, defender: unknown, damageDealt: number, forceDefenderHurt?: boolean) => Promise<void>;
            playRoundSequence: (playerRound: CombatRoundPlayerResult, opponentRound: CombatRoundPlayerResult) => Promise<void>;
            setNamedAnimation: () => Promise<void>;
        };
        const leftFighter = {
            canvas: document.createElement('canvas'),
            side: 'left',
            video: document.createElement('video'),
        };
        const rightFighter = {
            canvas: document.createElement('canvas'),
            side: 'right',
            video: document.createElement('video'),
        };
        spyOn(privateApi, 'getFighter').and.callFake((side) => side === 'left' ? leftFighter : rightFighter);
        const exchangeSpy = spyOn(privateApi, 'playAttackExchange').and.returnValue(Promise.resolve());
        spyOn(privateApi, 'setNamedAnimation').and.returnValue(Promise.resolve());

        await privateApi.playRoundSequence(
            createRoundResult('p1', CombatPosture.Offensive, 2, 0),
            createRoundResult('p2', CombatPosture.Defensive, 0, 2),
        );

        expect(exchangeSpy).toHaveBeenCalledTimes(1);
        expect(exchangeSpy).toHaveBeenCalledWith(leftFighter, rightFighter, 2, true);
    });

    it('should animate only the opponent side when the opponent is offensive and the player is defensive', async () => {
        const privateApi = component as unknown as {
            getFighter: (side: 'left' | 'right') => unknown;
            playAttackExchange: (attacker: unknown, defender: unknown, damageDealt: number, forceDefenderHurt?: boolean) => Promise<void>;
            playRoundSequence: (playerRound: CombatRoundPlayerResult, opponentRound: CombatRoundPlayerResult) => Promise<void>;
            setNamedAnimation: () => Promise<void>;
        };
        const leftFighter = {
            canvas: document.createElement('canvas'),
            side: 'left',
            video: document.createElement('video'),
        };
        const rightFighter = {
            canvas: document.createElement('canvas'),
            side: 'right',
            video: document.createElement('video'),
        };
        spyOn(privateApi, 'getFighter').and.callFake((side) => side === 'left' ? leftFighter : rightFighter);
        const exchangeSpy = spyOn(privateApi, 'playAttackExchange').and.returnValue(Promise.resolve());
        spyOn(privateApi, 'setNamedAnimation').and.returnValue(Promise.resolve());

        await privateApi.playRoundSequence(
            createRoundResult('p1', CombatPosture.Defensive, 0, 2),
            createRoundResult('p2', CombatPosture.Offensive, 2, 0),
        );

        expect(exchangeSpy).toHaveBeenCalledTimes(1);
        expect(exchangeSpy).toHaveBeenCalledWith(rightFighter, leftFighter, 2, true);
    });

    it('should play victory for the winner and ko for the loser when combat ends', async () => {
        const privateApi = component as unknown as {
            getFighterForPlayer: (playerId: string) => unknown;
            playAnimationOnce: (fighter: unknown, animation: string) => Promise<void>;
            playResultSequence: (result: CombatResult) => Promise<void>;
        };
        const leftFighter = {
            canvas: document.createElement('canvas'),
            side: 'left',
            video: document.createElement('video'),
        };
        const rightFighter = {
            canvas: document.createElement('canvas'),
            side: 'right',
            video: document.createElement('video'),
        };
        spyOn(privateApi, 'getFighterForPlayer').and.callFake((playerId) => playerId === 'p1' ? leftFighter : rightFighter);
        const animationSpy = spyOn(privateApi, 'playAnimationOnce').and.returnValue(Promise.resolve());

        await privateApi.playResultSequence({
            endedByAbandon: false,
            loserId: 'p2',
            winnerId: 'p1',
        });

        expect(animationSpy).toHaveBeenCalledWith(leftFighter, 'victory');
        expect(animationSpy).toHaveBeenCalledWith(rightFighter, 'ko');
    });
});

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

function createRoundResult(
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

function createPlayer(name: string, id = 'p1') {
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
            hasFlag: false,
            health: 4,
            movementLeft: 4,
            position: { row: 0, col: 0 },
            spawn: { row: 0, col: 0 },
            team: null,
            victories: 0,
        },
    };
}
