import { GameObjects, GridCoord } from './game';
import type { BuffType, Player, PlayerState } from './player';

export type PlayerId = string;
export type PartyId = string;

export enum TurnPhase {
    PreTurn = 'pre-turn',
    Turn = 'turn',
    Combat = 'combat',
    Ended = 'ended',
    Buff = 'buff',
}

export enum SessionState {
    Waiting = 'waiting',
    Started = 'started',
    Finished = 'finished',
}

export enum GameMode {
    Classic = 'classic',
    Ctf = 'ctf',
}

export const CTF_TEAM_COUNT = 2;

export enum GameStatus {
    Waiting = 'waiting',
    Running = 'running',
    Ended = 'ended',
    Cancelled = 'cancelled',
}

export enum TeamName {
    TheOlympians = 'The Olympians',
    TheTitans = 'The Titans',
    TheAegis = 'The Aegis',
    TheSpartans = 'The Spartans',
    ThePegasi = 'The Pegasi',
}

export interface PartyTeam {
    name: TeamName;
    players: PartyPlayer[];
}

export interface FlagTransferRequest {
    id: number;
    requesterId: PlayerId;
    targetId: PlayerId;
}

export enum CombatPosture {
    Offensive = 'offensive',
    Defensive = 'defensive',
    None = 'none',
}

export interface InspectTileInfo {
    row: number;
    col: number;
    movementCost: number;
    effect: string;
}

export interface InspectPlayerInfo {
    playerId: PlayerId;
    name: string;
    avatar: string;
}

export interface TileInspectResult {
    kind: 'tile';
    tile: InspectTileInfo;
}

export interface PlayerInspectResult {
    kind: 'player';
    player: InspectPlayerInfo;
}

export type InspectInfo = TileInspectResult | PlayerInspectResult;

export interface TurnState {
    order: PlayerId[];
    currentIndex: number;
    phase: TurnPhase;
    preTurnRemainingSeconds: number;
    turnRemainingSeconds: number;
}

export interface PartyPlayer {
    attributes: Player;
    state: PlayerState;
}

export interface SanctuaryState {
    pos: GridCoord;
    timeSinceUsed?: number;
    type: BuffType;
}

export interface PartySnapshot {
    id: PartyId;
    state: SessionState;
    gameId: string;
    mode: GameMode;
    turn: TurnState;
    players: PartyPlayer[];
    teams?: PartyTeam[];
    visibleSpawns: GridCoord[];
    debugMode: boolean;
    endedWithoutWinner?: boolean;
    combat?: CombatState;
    combatFeedback?: CombatFeedback;
    sanctuaries: SanctuaryState[];
    buff?: BuffState;
    flag: GridCoord | undefined;
    objects?: GameObjects;
    flagTransferRequest?: FlagTransferRequest;
}

export interface EndGamePlayerSummary {
    avatar: string;
    defeats: number;
    id: PlayerId;
    name: string;
    totalHealthDealt: number;
    totalHealthLost: number;
    victories: number;
    visitedTilesPercentage: number;
}

export interface GameMapState {
    grid: number[][];
    spawnPoints: GridCoord[];
}

export interface GameState {
    partyId: PartyId;
    gameId: string;
    mode: GameMode;
    status: GameStatus;
    activePlayerId: PlayerId | null;
    turnRemainingMs: number;
    transitionRemainingMs: number;
    players: PartyPlayer[];
    map: GameMapState;
    log: string[];
    combat?: CombatState;
}

export interface EndGamePlayerStatistics {
    id: PlayerId;
    name: string;
    avatar: string;
    combats: number;
    victories: number;
    defeats: number;
    hpLost: number;
    hpDealt: number;
    tilesVisitedPercentage: number;
    abandoned: boolean;
}

export interface EndGameGlobalStatistics {
    gameDurationSeconds: number;
    totalTurns: number;
    tilesVisitedPercentage: number;
    doorsManipulatedPercentage: number;
    sanctuariesUsedPercentage: number;
    flagHoldersCount: number;
    doorsApplicable?: boolean;
    sanctuariesApplicable?: boolean;
    flagHoldersApplicable?: boolean;
}

export interface EndGameStatistics {
    players: EndGamePlayerStatistics[];
    global: EndGameGlobalStatistics;
}

export interface CombatState {
    p1Id: PlayerId;
    p2Id: PlayerId;
    initiatorId: PlayerId;
    combatTurn: number;
    remainingSeconds: number;
    posture: CombatPostureState;
    choices: CombatChoiceState;
    lastRound?: CombatRoundResult;
    result?: CombatResult;
}

export interface BuffState {
    pId: PlayerId;
    sanctuaryPos: GridCoord;
    choice: BuffChoice;
    playerSubmitted: boolean;
}

export enum BuffChoice {
    None = 'none',
    Regular = 'regular',
    DoubleOrNothing = 'doubleOrNothing',
    Cancel = 'cancel',
}

export interface CombatPostureState {
    p1: CombatPosture;
    p2: CombatPosture;
}

export interface CombatChoiceState {
    p1Submitted: boolean;
    p2Submitted: boolean;
}

export interface CombatRollDetail {
    base: number;
    postureBonus: number;
    dice: number;
    penalty: number;
    total: number;
}

export interface CombatRoundPlayerResult {
    playerId: PlayerId;
    posture: CombatPosture;
    attack: CombatRollDetail;
    defense: CombatRollDetail;
    attackDelta: number;
    damageDealt: number;
    damageReceived: number;
    remainingHealth: number;
}

export interface BuffRoundPlayerResult {
    playerId: PlayerId;
    choice: BuffChoice;
    bonusAttack: number;
    bonusDefense: number;
    bonusHealth: number;
}

export interface CombatRoundResult {
    round: number;
    p1: CombatRoundPlayerResult;
    p2: CombatRoundPlayerResult;
}

export interface CombatResult {
    winnerId: PlayerId | null;
    loserId: PlayerId | null;
    endedByAbandon: boolean;
}

export interface CombatFeedback {
    id: number;
    p1Id: PlayerId;
    p2Id: PlayerId;
    result: CombatResult;
}
