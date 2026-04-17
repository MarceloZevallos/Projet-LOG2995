import { GridCoord } from '@common/game';
import { PartyPlayer, SanctuaryState } from '@common/party';
import { BuffType, PlayerBuff } from '@common/player';
import { Injectable } from '@nestjs/common';

@Injectable()
export class SanctuaryService {
    isSanctuaryUsable(sanctuaryPos: GridCoord, sanctuaries: SanctuaryState[]): boolean {
        if (!sanctuaries.length) return false;
        return sanctuaries.some(sanct => {
            if (this.isSamePosition(sanctuaryPos, sanct.pos)) {
                return sanct.timeSinceUsed === undefined || sanct.timeSinceUsed >= 2;
            }
            return false;
        });
    }

    private isSamePosition(pos1: GridCoord, pos2: GridCoord): boolean {
        return pos1.col === pos2.col && pos1.row === pos2.row;
    }

    getSanctuaryType(sanctuaryPos: GridCoord, sanctuaries: SanctuaryState[]): BuffType {
        const sanctuary = sanctuaries.find(sanct => this.isSamePosition(sanctuaryPos, sanct.pos));
        return sanctuary.type;
    }

    playerCanUseBuff(player: PartyPlayer, type: BuffType): boolean {
        const buff = player.state.buff[type as keyof PlayerBuff];
        return buff.timeSinceBuffed === undefined && buff.sanctuaryPos === undefined;
    }

    private applyInfo(player: PartyPlayer, type: BuffType, sanctuaryPos: GridCoord, isDouble: boolean): void {
        const playerBuff = player.state.buff[type as keyof PlayerBuff];
        playerBuff.isDouble = isDouble;
        playerBuff.sanctuaryPos = sanctuaryPos;
        playerBuff.timeSinceBuffed = 0;
    }

    applyBuff(player: PartyPlayer, type: BuffType, sanctuaryPos: GridCoord, isDouble: boolean) {
        const combatBonus = 1;
        const healingBonus = 2;

        if (!isDouble) {
            if (type === BuffType.Attack) {
                player.attributes.stats.attack += combatBonus;
                player.attributes.stats.defense += combatBonus;
            } else if (type === BuffType.Health) {
                const health = player.state.health;
                const maxHealth = player.attributes.stats.maxHealth;
                player.state.health = Math.min(health + healingBonus, maxHealth);
            }

            player.state.buff[type].gotBuff = true;
        } else {
            const randomResult = Math.round(Math.random()) * 2;
            if (type === BuffType.Attack) {
                player.attributes.stats.attack += combatBonus * randomResult;
                player.attributes.stats.defense += combatBonus * randomResult;
            } else if (type === BuffType.Health) {
                const health = player.state.health;
                const maxHealth = player.attributes.stats.maxHealth;
                player.state.health = Math.min(health + healingBonus * randomResult, maxHealth);
            }

            player.state.buff[type].gotBuff = !!randomResult;
        }

        this.applyInfo(player, type, sanctuaryPos, isDouble);
    }
}
