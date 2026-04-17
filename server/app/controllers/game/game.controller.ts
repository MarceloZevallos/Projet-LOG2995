import { AdminGateway } from '@app/gateways/admin/admin.gateway';
import { GameGateway } from '@app/gateways/game/game.gateway';
import { Game } from '@app/model/database/game';
import { CreateGameDto } from '@app/model/dto/game/create-game.dto';
import { UpdateGameDto, UpdateVisibilityDto } from '@app/model/dto/game/update-game.dto';
import { GameService } from '@app/services/game/game.service';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Param, Patch, Post, Put, Res } from '@nestjs/common';
import { ApiCreatedResponse, ApiInternalServerErrorResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { validateTerrainAccessibility, validateTerrainCoverage } from './grid.verifier';

interface ValidationReason {
    code: string;
    details?: string;
}

interface GridValidationResult {
    shouldRejectImmediately: boolean;
    reasons: ValidationReason[];
}

interface LeaveSessionPayload {
    partyId?: string;
    playerId?: string;
}

const PERCENT_SCALE = 100;
const MIN_TERRAIN_PERCENT = 50;

@ApiTags('Games')
@Controller('games')
export class GameController {
    constructor(private readonly gameService: GameService,
        private readonly adminGateway: AdminGateway,
        private readonly gameGateway: GameGateway,
    ) {}

    private sendError(response: Response, error: unknown): Response {
        if (error instanceof HttpException) {
            const errorResponse = error.getResponse();
            if (typeof errorResponse === 'string') {
                return response.status(error.getStatus()).json({ message: errorResponse });
            }
            return response.status(error.getStatus()).json(errorResponse);
        }
        return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ message: 'INTERNAL_SERVER_ERROR' });
    }

    private pushTerrainCoverageReason(reasons: ValidationReason[], coverage: number): void {
        reasons.push({
            code: 'TERRAIN_COVERAGE_INSUFFICIENT',
            details: `${Math.round(coverage * PERCENT_SCALE)}% < ${MIN_TERRAIN_PERCENT}%`,
        });
    }

    private buildInaccessibleTerrainReason(grid: number[][]): ValidationReason | null {
        const access = validateTerrainAccessibility(grid);
        if (access.ok) {
            return null;
        }

        const sampleText = access.sample?.map((sampleCell) => `(${sampleCell.row},${sampleCell.col})`).join(', ') ?? 'n/a';
        return {
            code: 'INACCESSIBLE_TERRAIN',
            details: `${access.unreachableCount} tuiles terrain inaccessibles (ex: ${sampleText})`,
        };
    }

    private validateGrid(grid?: number[][], includeAccessibility = false): GridValidationResult {
        const reasons: ValidationReason[] = [];
        if (!grid) {
            return { shouldRejectImmediately: false, reasons };
        }

        const coverage = validateTerrainCoverage(grid);
        if (!coverage.ok) {
            this.pushTerrainCoverageReason(reasons, coverage.coverage);
            return { shouldRejectImmediately: true, reasons };
        }

        if (!includeAccessibility) {
            return { shouldRejectImmediately: false, reasons };
        }

        const inaccessibleTerrainReason = this.buildInaccessibleTerrainReason(grid);
        if (inaccessibleTerrainReason) {
            reasons.push(inaccessibleTerrainReason);
        }

        return { shouldRejectImmediately: false, reasons };
    }

    @ApiOkResponse({
        description: 'Returns all games',
        type: Game,
        isArray: true,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Get('/')
    async allGames(@Res() response: Response): Promise<void> {
        try {
            const games = await this.gameService.getAllGames();
            response.status(HttpStatus.OK).json(games);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Returns visible games',
        type: Game,
        isArray: true,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Get('/visible')
    async visibleGames(@Res() response: Response): Promise<void> {
        try {
            const games = await this.gameService.getVisibleGames();
            response.status(HttpStatus.OK).json(games);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Get game by id',
        type: Game,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Get('/:id')
    async getGameById(@Param('id') id: string, @Res() response: Response): Promise<void> {
        try {
            const game = await this.gameService.getGame(id);
            response.status(HttpStatus.OK).json(game);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'modify game by id',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Put('/:id')
    async modifyGame(@Param('id') id: string, @Body() gameDto: UpdateGameDto, @Res() response: Response): Promise<void> {
        try {
            const validation = this.validateGrid(gameDto.grid);
            const reasons = validation.reasons;

            if (validation.shouldRejectImmediately) {
                throw new HttpException({ message: 'GAME_INVALID', reasons }, HttpStatus.BAD_REQUEST);
            }

            if (reasons.length > 0) {
                response.status(HttpStatus.BAD_REQUEST).json({ message: 'GAME_INVALID', reasons });
                return;
            }

            const updated = await this.gameService.modifyGame(id, gameDto);
            this.adminGateway.notifyGamesUpdated();
            response.status(HttpStatus.OK).json(updated);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiCreatedResponse({
        description: 'Add new game',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Post('/')
    async addGame(@Body() gameDto: CreateGameDto, @Res() response: Response): Promise<void> {
        try {
            const validation = this.validateGrid(gameDto.grid, true);
            const reasons = validation.reasons;

            if (validation.shouldRejectImmediately) {
                throw new HttpException({ message: 'GAME_INVALID', reasons }, HttpStatus.BAD_REQUEST);
            }

            if (reasons.length > 0) {
                response.status(HttpStatus.BAD_REQUEST).json({ message: 'GAME_INVALID', reasons });
                return;
            }

            const created = await this.gameService.addGame(gameDto);
            this.adminGateway.notifyGamesUpdated();
            response.status(HttpStatus.CREATED).json(created);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Modify a game',
        type: Game,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Patch('/:id/visibility')
    async modifyVisibility(@Param('id') id: string, @Body() visibilityDto: UpdateVisibilityDto, @Res() response: Response): Promise<void> {
        try {
            const game = await this.gameService.setVisibility(id, visibilityDto.isHidden);
            this.adminGateway.notifyGamesUpdated();
            response.status(HttpStatus.OK).json(game);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiNoContentResponse({
        description: 'Delete a game',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Delete('/:id')
    async deleteGame(@Param('id') id: string, @Res() response: Response): Promise<void> {
        try {
            await this.gameService.deleteGame(id);
            this.adminGateway.notifyGamesUpdated();
            response.status(HttpStatus.NO_CONTENT).send();
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Acknowledge a leave-session request sent during page unload',
    })
    @Post('/sessions/leave')
    async leaveGameSession(@Body() payload: LeaveSessionPayload, @Res() response: Response): Promise<void> {
        const { partyId, playerId } = payload;
        if (typeof partyId === 'string' && partyId.length > 0 && typeof playerId === 'string' && playerId.length > 0) {
            this.gameGateway.leaveSessionExternally(partyId, playerId);
        }

        response.status(HttpStatus.ACCEPTED).json({ ok: true });
    }
}
