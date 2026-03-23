import { computed, Injectable, signal } from '@angular/core';
import { Character } from '@common/character';
import { GridCoord } from '@common/game';
import { Message } from '@common/message';
import { PartyId, PartyPlayer, PlayerId } from '@common/party';

export interface PartyContext {
    partyId: PartyId;
    gameId: string;
    expectedPlayers: number;
    debugMode: boolean;
    player: PartyPlayer;
    waitingRoomMessages?: Message[];
}

interface SessionPlayerIdentity {
    userId: string;
    name: string;
    avatar?: string;
    character: Character;
    isOrganizer: boolean;
}

const PARTY_CONTEXT_STORAGE_KEY = 'party-context';
const DEFAULT_POSITION: GridCoord = { row: 0, col: 0 };

@Injectable({
    providedIn: 'root',
})
export class PartyService {
    readonly context = signal<PartyContext | null>(this.readStoredContext());
    readonly partyId = computed<PartyId | null>(() => this.context()?.partyId ?? null);
    readonly playerId = computed<PlayerId | null>(() => this.context()?.player.attributes.id ?? null);

    setContext(context: PartyContext): void {
        this.context.set(context);
        sessionStorage.setItem(PARTY_CONTEXT_STORAGE_KEY, JSON.stringify(context));
    }

    setParty(partyId: PartyId, playerId: PlayerId): void {
        const current = this.context();
        if (!current) return;

        this.setContext({
            ...current,
            partyId,
            player: {
                ...current.player,
                attributes: {
                    ...current.player.attributes,
                    id: playerId,
                },
            },
        });
    }

    updateGameId(gameId: string): void {
        const current = this.context();
        if (!current || current.gameId === gameId) return;
        this.setContext({ ...current, gameId });
    }

    updateExpectedPlayers(expectedPlayers: number): void {
        const current = this.context();
        if (!current || current.expectedPlayers === expectedPlayers) return;
        this.setContext({ ...current, expectedPlayers });
    }

    updateDebugMode(debugMode: boolean): void {
        const current = this.context();
        if (!current || current.debugMode === debugMode) return;
        this.setContext({ ...current, debugMode });
    }

    buildSessionPlayer(identity: SessionPlayerIdentity): PartyPlayer {
        return {
            attributes: {
                id: identity.userId,
                name: identity.name,
                avatar: identity.avatar || identity.character.avatar,
                isOrganizer: identity.isOrganizer,
                stats: {
                    maxHealth: identity.character.health,
                    speed: identity.character.speed,
                    attack: identity.character.attack.base,
                    defense: identity.character.defense.base,
                },
                dice: {
                    attack: identity.character.attack.dice,
                    defense: identity.character.defense.dice,
                },
                initialSpawn: { ...DEFAULT_POSITION },
            },
            state: {
                position: { ...DEFAULT_POSITION },
                health: identity.character.health,
                movementLeft: identity.character.speed,
                actionLeft: 1,
                victories: 0,
                team: null,
                active: false,
                hasFlag: false,
                spawn: { ...DEFAULT_POSITION },
                abandoned: false,
            },
        };
    }

    clearParty(): void {
        this.context.set(null);
        sessionStorage.removeItem(PARTY_CONTEXT_STORAGE_KEY);
    }

    private readStoredContext(): PartyContext | null {
        const rawContext = sessionStorage.getItem(PARTY_CONTEXT_STORAGE_KEY);
        if (!rawContext) return null;

        try {
            return JSON.parse(rawContext) as PartyContext;
        } catch {
            sessionStorage.removeItem(PARTY_CONTEXT_STORAGE_KEY);
            return null;
        }
    }
}
