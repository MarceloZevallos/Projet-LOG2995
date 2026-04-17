import { JoinGateway } from '@app/gateways/join/join.gateway';
import { JoinableGame } from '@app/model/database/joinable-game';
import { CreateJoinableGameDto } from '@app/model/dto/joinable-game/create-joinable-game.dto';
import { JoinJoinableGameDto } from '@app/model/dto/joinable-game/join-joinable-game.dto';
import { JoinableGameService } from '@app/services/joinable-game/joinable-game.service';
import { isJoinableGameFull } from '@common/joinable-game.utils';
import { Body, ConflictException, Controller, Delete, Get, HttpException, HttpStatus, Param, Post, Query, Res } from '@nestjs/common';
import { ApiCreatedResponse, ApiInternalServerErrorResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';

@ApiTags('Joinable games')
@Controller('joinable-games')
export class JoinableGameController {
    constructor(
        private readonly joinableGameService: JoinableGameService,
        private readonly joinGateway: JoinGateway,
    ) {}

    private sendError(response: Response, error: unknown): Response {
        if (error instanceof HttpException) {
            const payload = error.getResponse();
            if (typeof payload === 'string') {
                return response.status(error.getStatus()).json({
                    statusCode: error.getStatus(),
                    message: payload,
                });
            }
            return response.status(error.getStatus()).json(payload);
        }

        return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
            statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
            message: String(error),
        });
    }

    @ApiOkResponse({
        description: 'Returns all joinable games',
        type: JoinableGame,
        isArray: true,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Get('/')
    async allGames(@Res() response: Response): Promise<void> {
        try {
            const joinablesGames = await this.joinableGameService.getAllJoinableGames();
            response.status(HttpStatus.OK).json(joinablesGames);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Get joinable game by id',
        type: JoinableGame,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Get('/:id')
    async getJoinableGameById(@Param('id') id: string, @Res() response: Response): Promise<void> {
        try {
            const game = await this.joinableGameService.getJoinableGame(id);
            response.status(HttpStatus.OK).json(game);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Get joinable game availability',
        type: Object,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Get('/:id/status')
    async joinableGameStatus(
        @Param('id') id: string,
        @Query('playerSocketId') playerSocketId: string | undefined,
        @Res() response: Response,
    ): Promise<void> {
        try {
            const availability = await this.joinableGameService.getJoinableGameAvailability(id, playerSocketId);
            response.status(HttpStatus.OK).json(availability);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiCreatedResponse({
        description: 'Add new joinable game',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Post('/')
    async addJoinableGame(@Body() joinableGameDto: CreateJoinableGameDto, @Res() response: Response): Promise<void> {
        try {
            const created = await this.joinableGameService.addJoinableGame(joinableGameDto);
            this.joinGateway.notifyJoinableGamesUpdated();
            response.status(HttpStatus.CREATED).json(created);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiCreatedResponse({
        description: 'Add new player socket to joinable game',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Post('/:id')
    async joinJoinableGame(@Param('id') id: string, @Body() joinDto: JoinJoinableGameDto, @Res() response: Response): Promise<void> {
        try {
            const joinableGame = await this.joinableGameService.getJoinableGame(id);
            const hasReservedSlot = joinableGame.characterCreationSocketIds?.includes(joinDto.playerSocketId);
            if (isJoinableGameFull(joinableGame) && !hasReservedSlot) {
                throw new ConflictException('La partie joignable est complete.');
            }

            const rawSelections = (joinableGame.selectedAvatars ?? []) as unknown[];
            const alreadySelected = rawSelections.some((selection) => {
                if (selection && typeof selection === 'object' && 'avatar' in selection) {
                    return (selection as { avatar: string }).avatar === joinDto.selectedAvatar;
                }
                return false;
            });
            if (alreadySelected) {
                throw new ConflictException('Le personnage a deja ete selectionne.');
            }

            const updatedJoinableGame = await this.joinableGameService.joinJoinableGame(id, joinDto.playerSocketId, joinDto.selectedAvatar);
            if (isJoinableGameFull(updatedJoinableGame)) {
                this.joinGateway.notifyJoinableGameFull(updatedJoinableGame._id);
            }
            this.joinGateway.notifyJoinableGamesUpdated();
            response.status(HttpStatus.OK).json(updatedJoinableGame);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiNoContentResponse({
        description: 'Delete a joinable game',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Delete('/:id')
    async deleteJoinableGame(@Param('id') id: string, @Res() response: Response): Promise<void> {
        try {
            await this.joinableGameService.deleteJoinableGame(id);
            this.joinGateway.notifyJoinableGamesUpdated();
            response.status(HttpStatus.NO_CONTENT).send();
        } catch (error) {
            this.sendError(response, error);
        }
    }
}

