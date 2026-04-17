import { SimpleChange } from '@angular/core';
import { CombatPosture, CombatResult, CombatRoundPlayerResult } from '@common/party';
import {
    ARTEMIS_GREEN_CLOTHING_PIXEL,
    BRIGHT_GREEN_SCREEN_PIXEL,
    COMPRESSED_GREEN_SCREEN_PIXEL,
    createPlayer,
    createRoundResult,
    DARK_GREEN_CLOTHING_PIXEL,
    OPAQUE_ALPHA,
    POSEIDON_GREEN_CLOTHING_PIXEL,
    setupCombatPanelTest,
    type CombatPanelTestContext,
} from './combat-panel.spec.helpers';

describe('CombatPanelComponent animation sequences', () => {
    let context: CombatPanelTestContext;

    beforeEach(async () => {
        context = await setupCombatPanelTest();
    });

    it('should refresh idle animations when the current combat participants change after scene initialization', async () => {
        const privateApi = context.component as unknown as {
            getFighter: (side: 'left' | 'right') => unknown;
            isSceneReady: boolean;
            setNamedAnimation: (fighter: unknown, animation: string, shouldLoop: boolean) => Promise<void>;
        };
        const leftFighter = createFighter('left');
        const rightFighter = createFighter('right');
        privateApi.isSceneReady = true;
        context.component.currentPlayer = createPlayer('Aphrodite');
        context.component.opponent = createPlayer('Ares', 'p2');
        spyOn(privateApi, 'getFighter').and.callFake((side: 'left' | 'right') => side === 'left' ? leftFighter : rightFighter);
        const setNamedAnimationSpy = spyOn(privateApi, 'setNamedAnimation').and.returnValue(Promise.resolve());

        context.component.ngOnChanges({
            currentPlayer: new SimpleChange(undefined, context.component.currentPlayer, false),
            opponent: new SimpleChange(undefined, context.component.opponent, false),
        });

        await Promise.resolve();

        expect(setNamedAnimationSpy).toHaveBeenCalledWith(leftFighter, 'idle', true);
        expect(setNamedAnimationSpy).toHaveBeenCalledWith(rightFighter, 'idle', true);
    });

    it('should animate only the offensive side against a defensive side for a resolved round', async () => {
        const privateApi = context.component as unknown as {
            getFighter: (side: 'left' | 'right') => unknown;
            playAttackExchange: (attacker: unknown, defender: unknown, damageDealt: number, forceDefenderHurt?: boolean) => Promise<void>;
            playRoundSequence: (playerRound: CombatRoundPlayerResult, opponentRound: CombatRoundPlayerResult) => Promise<void>;
            setNamedAnimation: () => Promise<void>;
        };
        const leftFighter = createFighter('left');
        const rightFighter = createFighter('right');
        spyOn(privateApi, 'getFighter').and.callFake((side: 'left' | 'right') => side === 'left' ? leftFighter : rightFighter);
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
        const privateApi = context.component as unknown as {
            getFighter: (side: 'left' | 'right') => unknown;
            playAttackExchange: (attacker: unknown, defender: unknown, damageDealt: number, forceDefenderHurt?: boolean) => Promise<void>;
            playRoundSequence: (playerRound: CombatRoundPlayerResult, opponentRound: CombatRoundPlayerResult) => Promise<void>;
            setNamedAnimation: () => Promise<void>;
        };
        const leftFighter = createFighter('left');
        const rightFighter = createFighter('right');
        spyOn(privateApi, 'getFighter').and.callFake((side: 'left' | 'right') => side === 'left' ? leftFighter : rightFighter);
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
        const privateApi = context.component as unknown as {
            getFighterForPlayer: (playerId: string) => unknown;
            playAnimationOnce: (fighter: unknown, animation: string) => Promise<void>;
            playResultSequence: (result: CombatResult) => Promise<void>;
        };
        const leftFighter = createFighter('left');
        const rightFighter = createFighter('right');
        spyOn(privateApi, 'getFighterForPlayer').and.callFake((playerId: string) => playerId === 'p1' ? leftFighter : rightFighter);
        const animationSpy = spyOn(privateApi, 'playAnimationOnce').and.returnValue(Promise.resolve());

        await privateApi.playResultSequence({
            endedByAbandon: false,
            loserId: 'p2',
            winnerId: 'p1',
        });

        expect(animationSpy).toHaveBeenCalledWith(leftFighter, 'victory');
        expect(animationSpy).toHaveBeenCalledWith(rightFighter, 'ko');
    });

    it('should preserve darker green clothing pixels while removing the green screen', () => {
        const clothingFrame = createPixelFrame(DARK_GREEN_CLOTHING_PIXEL);

        removeGreenScreen(clothingFrame);

        expect(clothingFrame.data[3]).toBe(OPAQUE_ALPHA);
    });

    it('should preserve brighter green artemis clothing pixels with the gentle green profile', () => {
        context.component.currentPlayer = createPlayer('Artemis');
        const clothingFrame = createPixelFrame(ARTEMIS_GREEN_CLOTHING_PIXEL);

        removeGreenScreen(clothingFrame);

        expect(clothingFrame.data[3]).toBe(OPAQUE_ALPHA);
    });

    it('should preserve poseidon green clothing pixels with the gentle green profile', () => {
        context.component.currentPlayer = createPlayer('Poseidon');
        const clothingFrame = createPixelFrame(POSEIDON_GREEN_CLOTHING_PIXEL);

        removeGreenScreen(clothingFrame);

        expect(clothingFrame.data[3]).toBe(OPAQUE_ALPHA);
    });

    it('should still remove bright green screen pixels and compressed artifacts', () => {
        const greenScreenFrame = createPixelFrame(BRIGHT_GREEN_SCREEN_PIXEL);
        const compressedGreenFrame = createPixelFrame(COMPRESSED_GREEN_SCREEN_PIXEL);

        removeGreenScreen(greenScreenFrame);
        removeGreenScreen(compressedGreenFrame);

        expect(greenScreenFrame.data[3]).toBe(0);
        expect(compressedGreenFrame.data[3]).toBe(0);
    });

    function removeGreenScreen(frame: ImageData): void {
        const privateApi = context.component as unknown as {
            removeGreenScreen: (context: CanvasRenderingContext2D, canvas: HTMLCanvasElement, side: 'left' | 'right') => void;
        };
        const renderContext = {
            getImageData: () => frame,
            putImageData: jasmine.createSpy('putImageData'),
        } as unknown as CanvasRenderingContext2D;
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;

        privateApi.removeGreenScreen(renderContext, canvas, 'left');
    }
});

function createFighter(side: 'left' | 'right') {
    return {
        canvas: document.createElement('canvas'),
        side,
        video: document.createElement('video'),
    };
}

function createPixelFrame(pixel: number[]): ImageData {
    return new ImageData(Uint8ClampedArray.from(pixel), 1, 1);
}
