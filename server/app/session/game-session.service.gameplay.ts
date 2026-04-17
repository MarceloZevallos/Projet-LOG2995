import { GameObjects, GridCoord } from '@common/game';
import {
    BuffChoice,
    GameMode,
    PartyId,
    PartyPlayer,
    PartySnapshot,
    PlayerId,
    SanctuaryState,
    SessionState,
    TeamName,
    TurnPhase,
} from '@common/party';
import { BuffState } from '@common/player';
import { InteractionState, SessionEntry } from '@external/game-session.types';
import {
    getTileTypeAt,
    isWithinGridBounds,
    TILE_DOOR_CLOSED_ID,
    TILE_DOOR_OPENED_ID,
} from '@external/game-session.utils';
import type { Logger } from '@nestjs/common';
import { GameSessionServiceFoundation } from './game-session.service.foundation';

const TEAM_NAMES: TeamName[] = [TeamName.TheOlympians, TeamName.TheTitans];
const SHUFFLE_MIDPOINT = 0.5;

export abstract class GameSessionServiceGameplay extends GameSessionServiceFoundation {
    manageBuffs(snapshot: PartySnapshot, playerId: PlayerId): void {
        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player) return;

        const buff = player.state.buff;
        this.advanceAttackBuff(player, buff.attack);
        this.advanceHealthBuff(buff.health);
    }

    executeBuff(partyId: string, playerId: string, sanctuaryPos: GridCoord): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot, interactionByPlayer } = sessionState;

        if (snapshot.state !== SessionState.Started || snapshot.turn.phase !== TurnPhase.Turn || snapshot.combat) {
            return undefined;
        }

        const currentPlayerId = snapshot.turn.order[snapshot.turn.currentIndex];
        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player || player.state.abandoned || currentPlayerId !== playerId) {
            return undefined;
        }

        const interaction = interactionByPlayer.get(playerId);
        if (!interaction || !interaction.canAct || player.state.actionLeft <= 0) {
            return undefined;
        }

        if (!this.validSanctuaryBuff(player, sanctuaryPos, snapshot.sanctuaries)) {
            return undefined;
        }

        interactionByPlayer.set(playerId, { ...interaction, canAct: false });
        player.state.actionLeft = 0;
        snapshot.turn.phase = TurnPhase.Buff;
        snapshot.buff = {
            pId: playerId,
            sanctuaryPos,
            choice: BuffChoice.None,
            playerSubmitted: false,
        };

        this.resetVirtualTurnState(sessionState);
        if (this.isVirtualPlayer(player)) {
            return this.chooseBuffOption(partyId, playerId, BuffChoice.Regular) ?? snapshot;
        }
        return snapshot;
    }

    private validSanctuaryBuff(player: PartyPlayer, sanctuaryPos: GridCoord, sanctuaries: SanctuaryState[]): boolean {
        if (!this.isAdjacentToSanctuaryFootprint(player.state.position, sanctuaryPos)) {
            return false;
        }

        if (!this.sanctuaryService.isSanctuaryUsable(sanctuaryPos, sanctuaries)) {
            return false;
        }

        const sanctuaryType = this.sanctuaryService.getSanctuaryType(sanctuaryPos, sanctuaries);
        if (!this.sanctuaryService.playerCanUseBuff(player, sanctuaryType)) {
            return false;
        }

        return true;
    }

    chooseBuffOption(partyId: string, playerId: string, choice: BuffChoice): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const { snapshot, interactionByPlayer } = sessionState;

        if (
            snapshot.state !== SessionState.Started
            || snapshot.turn.phase !== TurnPhase.Buff
            || !snapshot.buff
        ) {
            return undefined;
        }

        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player || player.state.abandoned) {
            return undefined;
        }

        if (snapshot.buff.pId !== playerId) return undefined;

        snapshot.turn.phase = TurnPhase.Turn;

        if (snapshot.buff.playerSubmitted) return snapshot;

        const interaction = interactionByPlayer.get(playerId);
        if (!interaction) return undefined;
        if (!this.sanctuaryService.isSanctuaryUsable(snapshot.buff.sanctuaryPos, snapshot.sanctuaries)) {
            player.state.actionLeft = 1;
            interactionByPlayer.set(playerId, { ...interaction, canAct: true });
            snapshot.buff = undefined;
            return snapshot;
        }

        snapshot.buff.choice = choice;
        snapshot.buff.playerSubmitted = true;

        if (choice === BuffChoice.Cancel) {
            player.state.actionLeft = 1;
            snapshot.buff = undefined;
            interactionByPlayer.set(playerId, { ...interaction, canAct: true });
            return snapshot;
        }

        const type = this.sanctuaryService.getSanctuaryType(snapshot.buff.sanctuaryPos, snapshot.sanctuaries);
        if (!this.sanctuaryService.playerCanUseBuff(player, type)) {
            player.state.actionLeft = 1;
            interactionByPlayer.set(playerId, { ...interaction, canAct: true });
            snapshot.buff = undefined;
            return snapshot;
        }

        this.sanctuaryService.applyBuff(player, type, snapshot.buff.sanctuaryPos, choice === BuffChoice.DoubleOrNothing);
        this.updateSanctuaryCooldown(snapshot, snapshot.buff.sanctuaryPos, 0);
        this.markSanctuaryUsed(sessionState, snapshot.buff.sanctuaryPos);
        return snapshot;
    }

    executeAttack(partyId: string, attackerId: string, targetId: string): PartySnapshot | undefined {
        const snapshot = this.getSnapshot(partyId);
        if (!snapshot) return undefined;

        const attacker = snapshot.players.find((player) => player.attributes.id === attackerId);
        const target = snapshot.players.find((player) => player.attributes.id === targetId);
        if (attacker && target && this.areTeammates(attacker, target)) {
            return undefined;
        }

        return super.executeAttack(partyId, attackerId, targetId);
    }

    movePlayer(
        partyId: PartyId,
        playerId: PlayerId,
        newPosition: GridCoord,
        isTeleporting = false,
        logger?: Logger,
    ): PartySnapshot | undefined {
        const previousSnapshot = this.getSnapshot(partyId);
        if (
            previousSnapshot?.mode === GameMode.Ctf
            && !!previousSnapshot.flagTransferRequest
            && this.getCurrentTurnPlayerId(previousSnapshot) === playerId
        ) {
            return undefined;
        }
        if (previousSnapshot && this.isOnSanctuaryTile(newPosition, previousSnapshot.sanctuaries)) {
            return undefined;
        }

        const previousTurnPlayerId = this.getCurrentTurnPlayerId(previousSnapshot);
        const snapshot = super.movePlayer(partyId, playerId, newPosition, isTeleporting, logger);
        const sessionState = this.sessions.get(partyId);
        if (!snapshot || snapshot.mode !== GameMode.Ctf) return snapshot;

        this.clearExpiredFlagTransferOnTurnChange(snapshot, previousTurnPlayerId);
        const player = snapshot.players.find((currentPlayer) => currentPlayer.attributes.id === playerId);
        if (!player) return snapshot;

        if (player.state.carriedFlag) {
            player.state.carriedFlag = { ...player.state.position };
        } else if (this.isSamePosition(snapshot.flag, player.state.position)) {
            player.state.carriedFlag = { ...player.state.position };
            snapshot.flag = undefined;
            if (sessionState) {
                this.markFlagHolder(sessionState, playerId);
            }
        }

        this.maybeFinishCtfSession(snapshot, player);
        return snapshot;
    }

    reverseDoor(partyId: string, playerId: string, cellPos: GridCoord): PartySnapshot | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        const context = this.getDoorReverseContext(sessionState, playerId);
        if (!context) return undefined;
        const { snapshot, player, interaction } = context;
        const { interactionByPlayer } = sessionState;

        if (!this.areCardinallyAdjacent(player.state.position, cellPos)) {
            return undefined;
        }

        if (!isWithinGridBounds(sessionState.grid, cellPos.row, cellPos.col)) {
            return undefined;
        }

        const tileType = getTileTypeAt(sessionState.grid, cellPos.row, cellPos.col);
        if (tileType !== TILE_DOOR_CLOSED_ID && tileType !== TILE_DOOR_OPENED_ID) {
            return undefined;
        }

        const isClosingDoor = tileType === TILE_DOOR_OPENED_ID;
        if (isClosingDoor) {
            const isDoorOccupiedByPlayer = snapshot.players.some(
                (partyPlayer) => !partyPlayer.state.abandoned && this.isSamePosition(partyPlayer.state.position, cellPos),
            );
            if (isDoorOccupiedByPlayer) {
                return undefined;
            }

            const isDoorOccupiedByCtfFlag = snapshot.mode === GameMode.Ctf && this.isSamePosition(snapshot.flag, cellPos);
            if (isDoorOccupiedByCtfFlag) {
                return undefined;
            }
        }

        const updatedTileType = tileType === TILE_DOOR_CLOSED_ID ? TILE_DOOR_OPENED_ID : TILE_DOOR_CLOSED_ID;
        sessionState.grid[cellPos.col][cellPos.row] = updatedTileType;
        this.markDoorManipulated(sessionState, cellPos);

        interactionByPlayer.set(playerId, { ...interaction, canAct: false });
        player.state.actionLeft = 0;

        return this.shouldAutoEndTurn(player) ? this.advanceToNextPlayer(snapshot) : snapshot;
    }

    getTileType(partyId: string, cellPos: GridCoord): number | undefined {
        const sessionState = this.sessions.get(partyId);
        if (!sessionState) return undefined;
        if (!isWithinGridBounds(sessionState.grid, cellPos.row, cellPos.col)) return undefined;
        return getTileTypeAt(sessionState.grid, cellPos.row, cellPos.col);
    }

    getWinner(partyId: string): PartyPlayer | undefined {
        const snapshot = this.getSnapshot(partyId);
        if (!snapshot || snapshot.mode !== GameMode.Ctf) {
            return super.getWinner(partyId);
        }

        return snapshot.players.find((player) => this.isCtfWinner(player));
    }

    protected initializeSnapshot(snapshot: PartySnapshot, mode: GameMode, objects: GameObjects): void {
        snapshot.mode = mode;
        snapshot.flag = mode === GameMode.Ctf && objects.flag?.[0] ? { ...objects.flag[0] } : undefined;
        snapshot.flagTransferRequest = undefined;
        if (mode !== GameMode.Ctf) {
            snapshot.teams = undefined;
        }
    }

    protected assignTeams(snapshot: PartySnapshot): void {
        const shuffledPlayers = [...snapshot.players].sort(() => Math.random() - SHUFFLE_MIDPOINT);
        const splitIndex = Math.ceil(shuffledPlayers.length / 2);
        const teamAPlayers = shuffledPlayers.slice(0, splitIndex);
        const teamBPlayers = shuffledPlayers.slice(splitIndex);

        teamAPlayers.forEach((player) => {
            player.state.team = TEAM_NAMES[0];
        });
        teamBPlayers.forEach((player) => {
            player.state.team = TEAM_NAMES[1];
        });

        snapshot.teams = [
            { name: TEAM_NAMES[0], players: teamAPlayers },
            { name: TEAM_NAMES[1], players: teamBPlayers },
        ];
    }

    protected abstract isCtfWinner(player: PartyPlayer): boolean;
    protected abstract getDoorReverseContext(
        sessionState: SessionEntry,
        playerId: string,
    ): { snapshot: PartySnapshot; player: PartyPlayer; interaction: InteractionState } | null;

    protected executeVirtualBuff(partyId: string, playerId: PlayerId, sanctuaryPos: GridCoord): PartySnapshot | undefined {
        return this.executeBuff(partyId, playerId, sanctuaryPos);
    }

    protected executeVirtualDoorToggle(partyId: string, playerId: PlayerId, cellPos: GridCoord): PartySnapshot | undefined {
        return this.reverseDoor(partyId, playerId, cellPos);
    }

    private advanceAttackBuff(player: PartyPlayer, buffState: BuffState): void {
        if (
            buffState.timeSinceBuffed === undefined
            || buffState.sanctuaryPos === undefined
            || buffState.isDouble === undefined
            || buffState.gotBuff === undefined
        ) return;

        const nextTime = buffState.timeSinceBuffed + 1;
        if (nextTime >= 2) {
            if (buffState.gotBuff) {
                this.removeAttackBuff(player, buffState);
            }

            buffState.sanctuaryPos = undefined;
            buffState.timeSinceBuffed = undefined;
            buffState.isDouble = undefined;
            buffState.gotBuff = undefined;
            return;
        }

        buffState.timeSinceBuffed = nextTime;
    }

    private advanceHealthBuff(buffState: BuffState): void {
        if (
            buffState.timeSinceBuffed === undefined
            || buffState.sanctuaryPos === undefined
            || buffState.isDouble === undefined
            || buffState.gotBuff === undefined
        ) return;

        const nextTime = buffState.timeSinceBuffed + 1;
        if (nextTime >= 2) {
            buffState.sanctuaryPos = undefined;
            buffState.timeSinceBuffed = undefined;
            buffState.isDouble = undefined;
            buffState.gotBuff = undefined;
            return;
        }

        buffState.timeSinceBuffed = nextTime;
    }

    private removeAttackBuff(player: PartyPlayer, buffState: BuffState): void {
        const combatBonus = 1;
        const factor = buffState.isDouble ? 2 : 1;
        player.attributes.stats.attack -= combatBonus * factor;
        player.attributes.stats.defense -= combatBonus * factor;
    }

    private updateSanctuaryCooldown(snapshot: PartySnapshot, sanctuaryPos: GridCoord | undefined, timeSinceUsed?: number): void {
        if (!sanctuaryPos) return;
        const sanctuary = snapshot.sanctuaries.find(
            (currentSanctuary) => currentSanctuary.pos.row === sanctuaryPos.row
                && currentSanctuary.pos.col === sanctuaryPos.col,
        );
        if (!sanctuary) return;
        sanctuary.timeSinceUsed = timeSinceUsed;
    }

    private isAdjacentToSanctuaryFootprint(playerPosition: GridCoord, sanctuaryAnchor: GridCoord): boolean {
        const footprint: GridCoord[] = [
            sanctuaryAnchor,
            { row: sanctuaryAnchor.row + 1, col: sanctuaryAnchor.col },
            { row: sanctuaryAnchor.row, col: sanctuaryAnchor.col + 1 },
            { row: sanctuaryAnchor.row + 1, col: sanctuaryAnchor.col + 1 },
        ];

        return footprint.some((tilePos) => this.areCardinallyAdjacent(playerPosition, tilePos));
    }

    private isOnSanctuaryTile(position: GridCoord, sanctuaries: PartySnapshot['sanctuaries']): boolean {
        return sanctuaries.some((sanctuary) =>
            position.row >= sanctuary.pos.row
            && position.row <= sanctuary.pos.row + 1
            && position.col >= sanctuary.pos.col
            && position.col <= sanctuary.pos.col + 1,
        );
    }
}
