import { PartySnapshot } from './party';


export interface SnapshotTimer {
    preTurnRemainingSeconds: number;
    turnRemainingSeconds: number;
}

export interface Snapshot extends PartySnapshot {
    id: string;
    gameId: string;
    timer: SnapshotTimer;
    logs: string[];
}
