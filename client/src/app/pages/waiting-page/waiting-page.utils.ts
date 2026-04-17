import { WritableSignal } from '@angular/core';
import {
    BASE_ATTACK,
    BASE_DEFENSE,
    BASE_HEALTH,
    BASE_SPEED,
    BONUS_HEALTH,
    BONUS_SPEED,
    DiceOption,
} from '@app/constants/game-creation-page.constants';
import { ChatMessage, Lobby, LobbyPlayer } from '@app/services/lobby/lobby-client.types';
import { formatChatMessageTime } from '@app/utils/chat-message.utils';
import { Character } from '@common/character';
import { Message } from '@common/message';
import { VirtualPlayerProfile } from '@common/player';
import { getMaxPlayersForGameSize } from './waiting-page.helpers';

export interface VirtualBonusLabels {
    attribute: Record<'health' | 'speed', string>;
    combat: Record<'attack' | 'defense', string>;
}

export const VIRTUAL_PROFILE_LABELS: Record<VirtualPlayerProfile, string> = {
    aggressive: 'Agressif',
    defensive: 'Defensif',
};

export const VIRTUAL_BONUS_LABELS: VirtualBonusLabels = {
    attribute: {
        health: 'Vie +2',
        speed: 'Vitesse +2',
    },
    combat: {
        attack: 'De attaque D6',
        defense: 'De defense D6',
    },
};

const DEFAULT_USER_ID_LENGTH = 7;
const DEFAULT_USER_ID_START = 2;
const DEFAULT_USER_ID_SUFFIX_LENGTH = 4;
const DEFAULT_ENCODING_RADIX = 36;

export function normalizeLobbyState(lobby: Lobby, gameSize?: number): Lobby {
    const maxPlayers = getMaxPlayersForGameSize(gameSize)
        ?? (typeof lobby.maxPlayers === 'number' ? lobby.maxPlayers : lobby.players.length);
    return {
        ...lobby,
        players: [...lobby.players],
        maxPlayers,
        locked: lobby.locked || lobby.players.length >= maxPlayers,
    };
}

export function upsertLobbyPlayer(playersSignal: WritableSignal<LobbyPlayer[]>, player: LobbyPlayer): void {
    const existingPlayers = playersSignal();
    const existingIndex = existingPlayers.findIndex((currentPlayer) => currentPlayer.userId === player.userId);
    if (existingIndex === -1) {
        playersSignal.set([...existingPlayers, player]);
        return;
    }

    const updatedPlayers = [...existingPlayers];
    updatedPlayers[existingIndex] = { ...updatedPlayers[existingIndex], ...player };
    playersSignal.set(updatedPlayers);
}

export function appendSortedMessage(messages: ChatMessage[], message: ChatMessage): ChatMessage[] {
    const nextMessages = [...messages];
    const incomingTimestamp = getMessageTimestamp(message);
    const lastMessage = nextMessages[nextMessages.length - 1];
    if (!lastMessage || incomingTimestamp >= getMessageTimestamp(lastMessage)) {
        nextMessages.push(message);
        return nextMessages;
    }

    let insertIndex = nextMessages.length - 1;
    while (insertIndex >= 0 && getMessageTimestamp(nextMessages[insertIndex]) > incomingTimestamp) {
        insertIndex--;
    }
    nextMessages.splice(insertIndex + 1, 0, message);
    return nextMessages;
}

export function buildWaitingRoomMessages(messages: ChatMessage[]): Message[] {
    return messages.map((message) => {
        const author = message.name?.trim() || message.userId || 'Inconnu';
        const time = formatChatMessageTime(message.at);
        return {
            title: author,
            body: time ? `[${time}] ${message.message}` : message.message,
        };
    });
}

export function buildVirtualCharacter(player: LobbyPlayer): Character {
    const bonuses = player.virtualBonuses;
    const attributeBonus = bonuses?.attribute;
    const combatBonus = bonuses?.combat;

    return {
        name: player.name,
        avatar: player.avatar || '',
        health: attributeBonus === 'health' ? BONUS_HEALTH : BASE_HEALTH,
        speed: attributeBonus === 'speed' ? BONUS_SPEED : BASE_SPEED,
        attack: {
            base: BASE_ATTACK,
            dice: combatBonus === 'attack' ? DiceOption.D6 : DiceOption.D4,
        },
        defense: {
            base: BASE_DEFENSE,
            dice: combatBonus === 'defense' ? DiceOption.D6 : DiceOption.D4,
        },
    };
}

export function getVirtualPlayerBonusesLabel(player: LobbyPlayer, labels: VirtualBonusLabels): string {
    if (!player.virtualBonuses) return '';
    const attributeKey = player.virtualBonuses.attribute as keyof VirtualBonusLabels['attribute'];
    const combatKey = player.virtualBonuses.combat as keyof VirtualBonusLabels['combat'];
    const attribute = labels.attribute[attributeKey];
    const combat = labels.combat[combatKey];
    return `${attribute} - ${combat}`;
}

export function isVirtualLobbyPlayer(player: LobbyPlayer): boolean {
    return player.userId.startsWith('jv-');
}

function getMessageTimestamp(message: ChatMessage): number {
    return new Date(message.at).getTime();
}

export function generateWaitingUserId(
    encodingRadix = DEFAULT_ENCODING_RADIX,
    userIdStart = DEFAULT_USER_ID_START,
    userIdLength = DEFAULT_USER_ID_LENGTH,
): string {
    return Math.random()
        .toString(encodingRadix)
        .slice(userIdStart, userIdStart + userIdLength);
}

export function resolveWaitingDisplayName(name: string | undefined, userId: string, userIdSuffixLength = DEFAULT_USER_ID_SUFFIX_LENGTH): string {
    const fallbackName = `Joueur-${userId.slice(-userIdSuffixLength)}`;
    return (name || fallbackName).trim();
}
