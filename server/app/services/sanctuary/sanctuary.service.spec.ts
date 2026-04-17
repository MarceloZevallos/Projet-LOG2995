import { GridCoord, Sanctuary } from '@common/game';
import { PartyPlayer, SanctuaryState } from '@common/party';
import { BuffType } from '@common/player';
import { SanctuaryService } from './sanctuary.service';

const DOUBLE_BUFFED_STAT = 6;
const REGULAR_STAT = 4;
const HEALED_STAT = 6;
const BUFFED_STAT = 5;

describe('SanctuaryService', () => {
    let service: SanctuaryService;

    beforeEach(() => {
        service = new SanctuaryService();
    });

    it('isSanctuaryUsable should return false if sanctuary is on cooldown', () => {
        const pos: GridCoord = { row: 1, col: 1 };
        const sanctuaries: SanctuaryState[] = [{ pos, type: BuffType.Attack, timeSinceUsed: 1 }];
        expect(service.isSanctuaryUsable(pos, sanctuaries)).toBe(false);
    });

    it('isSanctuaryUsable should return true when cooldown is two turns or more', () => {
        const pos: GridCoord = { row: 1, col: 1 };
        const sanctuaries: SanctuaryState[] = [{ pos, type: BuffType.Attack, timeSinceUsed: 2 }];
        expect(service.isSanctuaryUsable(pos, sanctuaries)).toBe(true);
    });

    it('playerCanUseBuff should not allow an attack buff that is already active', () => {
        const player = createPlayer();
        player.state.buff.attack.timeSinceBuffed = 0;
        player.state.buff.attack.sanctuaryPos = { row: 0, col: 1 };
        expect(service.playerCanUseBuff(player, BuffType.Attack)).toBe(false);
    });

    it('applyBuff with combat buff should apply regular attack buff to attack and defense', () => {
        const player = createPlayer();
        const sanctuaryPos: GridCoord = { row: 0, col: 1 };
        service.applyBuff(player, BuffType.Attack, sanctuaryPos, false);

        expect(player.attributes.stats.attack).toBe(BUFFED_STAT);
        expect(player.attributes.stats.defense).toBe(BUFFED_STAT);
        expect(player.state.buff.attack.gotBuff).toBe(true);
        expect(player.state.buff.attack.timeSinceBuffed).toBe(0);
        expect(player.state.buff.attack.sanctuaryPos).toEqual(sanctuaryPos);
    });

    it('applyBuff should heal by 2 with regular health buff without exceeding max health', () => {
        const player = createPlayer();
        const sanctuaryPos: GridCoord = { row: 0, col: 1 };
        player.state.health = 5;

        service.applyBuff(player, BuffType.Health, sanctuaryPos, false);

        expect(player.state.health).toBe(HEALED_STAT);
        expect(player.state.buff.health.gotBuff).toBe(true);
        expect(player.state.buff.health.timeSinceBuffed).toBe(0);
        expect(player.state.buff.health.sanctuaryPos).toEqual(sanctuaryPos);
    });

    it('applyBuff should nit buff if double or nothing is lost', () => {
        const player = createPlayer();
        const sanctuaryPos: GridCoord = { row: 0, col: 1 };
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
        service.applyBuff(player, BuffType.Attack, sanctuaryPos, true);

        expect(player.attributes.stats.attack).toBe(REGULAR_STAT);
        expect(player.attributes.stats.defense).toBe(REGULAR_STAT);
        expect(player.state.buff.attack.gotBuff).toBe(false);
        expect(player.state.buff.attack.isDouble).toBe(true);

        randomSpy.mockRestore();
    });

    it('applyBuff should double buff if double or nothing is won', () => {
        const player = createPlayer();
        const sanctuaryPos: GridCoord = { row: 0, col: 1 };
        const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(1);
        service.applyBuff(player, BuffType.Attack, sanctuaryPos, true);

        expect(player.attributes.stats.attack).toBe(DOUBLE_BUFFED_STAT);
        expect(player.attributes.stats.defense).toBe(DOUBLE_BUFFED_STAT);
        expect(player.state.buff.attack.gotBuff).toBe(true);
        expect(player.state.buff.attack.isDouble).toBe(true);

        randomSpy.mockRestore();
    });

    it('getSanctuaryType should return the right sanctuary type', () => {
        const sanctuaries: Sanctuary[] = [{ pos: { row: 2, col: 2 }, type: BuffType.Health }];
        expect(service.getSanctuaryType({ row: 2, col: 2 }, sanctuaries)).toBe(BuffType.Health);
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
