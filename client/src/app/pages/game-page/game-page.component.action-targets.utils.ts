import { Cell } from '@app/classes/cell';
import { Grid } from '@app/classes/grid';
import { canPlayersFight } from '@app/pages/game-page/game-page.helpers';
import { GridCoord } from '@common/game';
import { PartyPlayer } from '@common/party';

interface ResolveAvailableActionTargetsParams {
    player: PartyPlayer;
    grid: Grid;
    adjacentDistance: number;
    getPlayerAtCell(cell: Cell): PartyPlayer | undefined;
    getSanctuaryPos(cell: Cell): GridCoord | null;
    isSanctuaryUsable(sanctuaryPos: GridCoord): boolean;
}

export function resolveAvailableActionTargets(params: ResolveAvailableActionTargetsParams): GridCoord[] {
    const highlightedTargets: GridCoord[] = [];
    const highlightedTargetKeys = new Set<string>();
    const { row, col } = params.player.state.position;
    const candidates: GridCoord[] = [
        { row: row + 1, col },
        { row: row - 1, col },
        { row, col: col + 1 },
        { row, col: col - 1 },
    ];

    for (const candidate of candidates) {
        const cell = params.grid.cells[candidate.col]?.[candidate.row];

        if (!cell) continue;

        const targetPlayer = params.getPlayerAtCell(cell);
        if (targetPlayer && canPlayersFight(params.player, targetPlayer, params.adjacentDistance)) {
            addHighlightedTarget(candidate, highlightedTargets, highlightedTargetKeys);
            continue;
        }

        const sanctuaryPos = params.getSanctuaryPos(cell);
        if (sanctuaryPos && params.isSanctuaryUsable(sanctuaryPos)) {
            addSanctuaryFootprintTargets(sanctuaryPos, params.grid, highlightedTargets, highlightedTargetKeys);
            continue;
        }

        if (cell.texture.includes('door'))
            addHighlightedTarget(candidate, highlightedTargets, highlightedTargetKeys);
    }
    return highlightedTargets;
}

function addSanctuaryFootprintTargets(
    sanctuaryPos: GridCoord,
    grid: Grid,
    highlightedTargets: GridCoord[],
    highlightedTargetKeys: Set<string>,
): void {
    const footprint: GridCoord[] = [
        sanctuaryPos,
        { row: sanctuaryPos.row + 1, col: sanctuaryPos.col },
        { row: sanctuaryPos.row, col: sanctuaryPos.col + 1 },
        { row: sanctuaryPos.row + 1, col: sanctuaryPos.col + 1 },
    ];

    for (const coord of footprint) {
        if (!grid.cells[coord.col]?.[coord.row]) continue;
        addHighlightedTarget(coord, highlightedTargets, highlightedTargetKeys);
    }
}

function addHighlightedTarget(target: GridCoord, highlightedTargets: GridCoord[], highlightedTargetKeys: Set<string>): void {
    const targetKey = `${target.row},${target.col}`;
    if (highlightedTargetKeys.has(targetKey)) return;

    highlightedTargetKeys.add(targetKey);
    highlightedTargets.push(target);
}
