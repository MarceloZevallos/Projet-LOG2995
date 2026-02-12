import { AdminGateway } from '@app/gateways/admin/admin.gateway';
import { Game } from '@app/model/database/game';
import { CreateGameDto } from '@app/model/dto/game/create-game.dto';
import { UpdateGameDto, UpdateVisibilityDto } from '@app/model/dto/game/update-game.dto';
import { GameService } from '@app/services/game/game.service';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Param, Patch, Post, Put, Res } from '@nestjs/common';
import { ApiCreatedResponse, ApiInternalServerErrorResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { validateTerrainAccessibility, validateTerrainCoverage } from './grid.verifier';

type ValidationReason = { code: string; details?: string };
const PERCENT_SCALE = 100;
const MIN_TERRAIN_PERCENT = 50;

@ApiTags('Games')
@Controller('games')
export class GameController {
    constructor(private readonly gamesService: GameService,
        private readonly adminGateway: AdminGateway,
    ) {}

    private sendError(response: Response, error: unknown): Response {
        if (error instanceof HttpException) return response.status(error.getStatus()).send(String(error));
        return response.status(HttpStatus.INTERNAL_SERVER_ERROR).send(String(error));
    }

    private pushTerrainCoverageReason(reasons: ValidationReason[], coverage: number): void {
        reasons.push({
            code: 'TERRAIN_COVERAGE_INSUFFICIENT',
            details: `${Math.round(coverage * PERCENT_SCALE)}% < ${MIN_TERRAIN_PERCENT}%`,
        });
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
            const games = await this.gamesService.getAllGames();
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
            const games = await this.gamesService.getVisibleGames();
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
    async subjectCode(@Param('id') id: string, @Res() response: Response): Promise<void> {
        try {
            const game = await this.gamesService.getGame(id);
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
            const reasons: ValidationReason[] = [];

            if (gameDto.grid) {
                const result = validateTerrainCoverage(gameDto.grid);
                if (!result.ok) {
                    this.pushTerrainCoverageReason(reasons, result.coverage);
                    throw new HttpException({ message: 'GAME_INVALID', reasons }, HttpStatus.BAD_REQUEST);
                }
            }

            if (reasons.length > 0) {
                response.status(HttpStatus.BAD_REQUEST).json({ message: 'GAME_INVALID', reasons });
                return;
            }

            const updated = await this.gamesService.modifyGame(id, gameDto);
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
            const reasons: ValidationReason[] = [];

            if (gameDto.grid) {
                const result = validateTerrainCoverage(gameDto.grid);
                const access = validateTerrainAccessibility(gameDto.grid);

                if (!result.ok) {
                    this.pushTerrainCoverageReason(reasons, result.coverage);
                    throw new HttpException({ message: 'GAME_INVALID', reasons }, HttpStatus.BAD_REQUEST);
                }

                if (!access.ok) {
                    const sampleText = access.sample?.map((s) => `(${s.r},${s.c})`).join(', ') ?? 'n/a';
                    reasons.push({
                        code: 'INACCESSIBLE_TERRAIN',
                        details: `${access.unreachableCount} tuiles terrain inaccessibles (ex: ${sampleText})`,
                    });
                }
            }

            if (reasons.length > 0) {
                response.status(HttpStatus.BAD_REQUEST).json({ message: 'GAME_INVALID', reasons });
                return;
            }

            const created = await this.gamesService.addGame(gameDto);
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
            const game = await this.gamesService.setVisibility(id, visibilityDto.isHidden);
            this.adminGateway.notifyGamesUpdated();
            response.status(HttpStatus.OK).json(game);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Delete a game',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Delete('/:id')
    async deleteGame(@Param('id') id: string, @Res() response: Response): Promise<void> {
        try {
            await this.gamesService.deleteGame(id);
            this.adminGateway.notifyGamesUpdated();
            response.status(HttpStatus.OK).send();
        } catch (error) {
            this.sendError(response, error);
        }
    }
}
