import { Sanctuary } from '@common/game';
import { PartyPlayer } from '@common/party';
import { BuffType } from '@common/player';
import { computeInactiveSanctuaries } from './game-page.component.base.utils';

describe('game-page.component.base.utils', () => {
    it('computeInactiveSanctuaries should mark sanctuaries with lower than 2 turns as inactive', () => {
        const inactive = computeInactiveSanctuaries(
            [
                { pos: { row: 1, col: 1 }, type: BuffType.Attack, timeSinceUsed: 0 },
                { pos: { row: 2, col: 2 }, type: BuffType.Health, timeSinceUsed: 1 },
                { pos: { row: 3, col: 3 }, type: BuffType.Attack, timeSinceUsed: 2 },
            ],
            [],
            undefined,
        );

        expect(inactive).toEqual([{ row: 1, col: 1 }, { row: 2, col: 2 }]);
    });

    it('computeInactiveSanctuaries should prevent all attack sanctuaries while player attack buff is still  active', () => {
        const boardSanctuaries: Sanctuary[] = [
            { pos: { row: 4, col: 4 }, type: BuffType.Attack },
            { pos: { row: 5, col: 5 }, type: BuffType.Attack },
            { pos: { row: 6, col: 6 }, type: BuffType.Health },
        ];

        const player = createPlayer();
        player.state.buff.attack.timeSinceBuffed = 0;
        const inactive = computeInactiveSanctuaries([], boardSanctuaries, player);

        expect(inactive).toEqual([{ row: 4, col: 4 }, { row: 5, col: 5 }]);
    });
});

function createPlayer(): PartyPlayer {
    return {
        attributes: {
            id: 'p1',
            name: 'p1',
            avatar: 'avatar.png',
            initialSpawn: { row: 0, col: 0 },
            stats: {
                maxHealth: 6,
                speed: 4,
                attack: 4,
                defense: 4,
            },
            dice: {
                attack: 'D4',
                defense: 'D6',
            },
        },
        state: {
            position: { row: 0, col: 0 },
            health: 6,
            movementLeft: 4,
            actionLeft: 1,
            victories: 0,
            team: null,
            active: true,
            carriedFlag: undefined,
            spawn: { row: 0, col: 0 },
            buff: {
                attack: {},
                health: {},
            },
        },
    };
}
