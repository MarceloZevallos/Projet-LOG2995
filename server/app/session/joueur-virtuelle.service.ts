import { GridCoord } from '@common/game';
import { CombatPosture, PartyPlayer } from '@common/party';
import { Injectable } from '@nestjs/common';

export type JoueurVirtuelleProfile = 'aggressive' | 'defensive';

export type JoueurVirtuelleActionType = 'move' | 'attack' | 'end-turn';

export interface JoueurVirtuelleDecision {
    type: JoueurVirtuelleActionType;
    targetPlayerId?: string;
    targetPosition?: GridCoord;
}

export interface JoueurVirtuelleTurnContext {
    self: PartyPlayer;
    profile: JoueurVirtuelleProfile;
    opponents: PartyPlayer[];
    reachablePositions: GridCoord[];
    getPathLength?: (from: GridCoord, to: GridCoord) => number;
}


export class JoueurVirtuelleConfig {
    static readonly delayBeforeActionMinSeconds = 0;
    static readonly delayBeforeActionMaxSeconds = 1;
    static readonly aggressiveSeeksClosestOpponent = true;
    static readonly defensiveAvoidsCombat = true;
}

const VIRTUAL_DELAY_MIN_SECONDS = JoueurVirtuelleConfig.delayBeforeActionMinSeconds;
const VIRTUAL_DELAY_MAX_SECONDS = JoueurVirtuelleConfig.delayBeforeActionMaxSeconds;

@Injectable()
export class JoueurVirtuelleService {

    decideNextAction(context: JoueurVirtuelleTurnContext): JoueurVirtuelleDecision {
        const { self, profile, opponents, reachablePositions, getPathLength } = context;
        const adjacentOpponent = this.findAdjacentOpponent(self, opponents);

        if (adjacentOpponent) {
            if (profile === 'aggressive') {
                return { type: 'attack', targetPlayerId: adjacentOpponent.attributes.id };
            }

            const saferPosition = this.pickDefensivePosition(self, opponents, reachablePositions);
            if (saferPosition) {
                return { type: 'move', targetPosition: saferPosition };
            }

            return { type: 'end-turn' };
        }

        if (reachablePositions.length > 0) {
            const bestMove = profile === 'aggressive'
                ? this.pickPositionTowardsClosestOpponent(self, opponents, reachablePositions, getPathLength)
                : this.pickDefensivePosition(self, opponents, reachablePositions);

            if (bestMove) {
                return { type: 'move', targetPosition: bestMove };
            }
        }

        return { type: 'end-turn' };
    }

    decideCombatPosture(profile: JoueurVirtuelleProfile): CombatPosture {
        return profile === 'defensive' ? CombatPosture.Defensive : CombatPosture.Offensive;
    }

    randomActionDelaySeconds(): number {
        const range = VIRTUAL_DELAY_MAX_SECONDS - VIRTUAL_DELAY_MIN_SECONDS + 1;
        return VIRTUAL_DELAY_MIN_SECONDS + Math.floor(Math.random() * range);
    }

    private findAdjacentOpponent(self: PartyPlayer, opponents: PartyPlayer[]): PartyPlayer | undefined {
        return opponents.find((opponent) => this.manhattanDistance(self.state.position, opponent.state.position) === 1);
    }

    private pickPositionTowardsClosestOpponent(
        self: PartyPlayer,
        opponents: PartyPlayer[],
        reachablePositions: GridCoord[],
        getPathLength?: (from: GridCoord, to: GridCoord) => number,
    ): GridCoord | undefined {
        if (opponents.length === 0) return undefined;

        const distanceFn = getPathLength || ((from: GridCoord, to: GridCoord) => this.manhattanDistance(from, to));

        const currentDistance = Math.min(...opponents.map((opponent) => distanceFn(self.state.position, opponent.state.position)));

        let best: GridCoord | undefined;
        let bestDistance = currentDistance;

        for (const candidate of reachablePositions) {
            const distance = Math.min(...opponents.map((opponent) => distanceFn(candidate, opponent.state.position)));
            if (distance < bestDistance) {
                bestDistance = distance;
                best = candidate;
            }
        }

        return best;
    }

    private pickDefensivePosition(
        self: PartyPlayer,
        opponents: PartyPlayer[],
        reachablePositions: GridCoord[],
    ): GridCoord | undefined {
        if (opponents.length === 0) return reachablePositions[0];


        const currentDistance = Math.min(...opponents.map((opponent) => this.manhattanDistance(self.state.position, opponent.state.position)));

        let best: GridCoord | undefined;
        let bestDistance = currentDistance;

        for (const candidate of reachablePositions) {
            const nearestDistance = Math.min(...opponents.map((opponent) => this.manhattanDistance(candidate, opponent.state.position)));


            if (nearestDistance > bestDistance) {
                bestDistance = nearestDistance;
                best = candidate;
            }
        }

        return best;
    }

    private manhattanDistance(from: GridCoord, to: GridCoord): number {
        return Math.abs(from.row - to.row) + Math.abs(from.col - to.col);
    }
}
