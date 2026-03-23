import { Character } from '@app/model/database/character';
import { CreateCharacterDto } from '@app/model/dto/character/create-character.dto';
import { CharacterService } from '@app/services/character/character.service';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Param, Post, Res } from '@nestjs/common';
import { ApiCreatedResponse, ApiInternalServerErrorResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';

@ApiTags('Characters')
@Controller('characters')
export class CharacterController {
    constructor(private readonly characterService: CharacterService,
        // private readonly adminGateway: AdminGateway,
    ) {}

    private sendError(response: Response, error: unknown): Response {
        if (error instanceof HttpException) return response.status(error.getStatus()).send(String(error));
        return response.status(HttpStatus.INTERNAL_SERVER_ERROR).send(String(error));
    }

    @ApiOkResponse({
        description: 'Returns all characters',
        type: Character,
        isArray: true,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Get('/')
    async allGames(@Res() response: Response): Promise<void> {
        try {
            const games = await this.characterService.getAllCharacters();
            response.status(HttpStatus.OK).json(games);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Get character by id',
        type: Character,
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Get('/:id')
    async subjectCode(@Param('id') id: string, @Res() response: Response): Promise<void> {
        try {
            const character = await this.characterService.getCharacter(id);
            response.status(HttpStatus.OK).json(character);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiCreatedResponse({
        description: 'Add new character',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Post('/')
    async addCharacter(@Body() characterDto: CreateCharacterDto, @Res() response: Response): Promise<void> {
        try {
            const created = await this.characterService.addCharacter(characterDto);
            // this.adminGateway.notifyGamesUpdated();
            response.status(HttpStatus.CREATED).json(created);
        } catch (error) {
            this.sendError(response, error);
        }
    }

    @ApiOkResponse({
        description: 'Delete a character',
    })
    @ApiInternalServerErrorResponse({
        description: 'Return INTERNAL_SERVER_ERROR http status when request fails',
    })
    @Delete('/:id')
    async deleteCharacter(@Param('id') id: string, @Res() response: Response): Promise<void> {
        try {
            await this.characterService.deleteCharacter(id);
            // this.adminGateway.notifyGamesUpdated();
            response.status(HttpStatus.OK).send();
        } catch (error) {
            this.sendError(response, error);
        }
    }
}