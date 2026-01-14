import { GAME_NAME_MAX_LENGTH } from '@app/model/dto/game/game.dto.constants';
import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsNumber, IsString, MaxLength } from 'class-validator';

export class CreateGameDto {
    @ApiProperty({ maxLength: GAME_NAME_MAX_LENGTH })
    @IsString()
    @MaxLength(GAME_NAME_MAX_LENGTH)
    name: string;

    @ApiProperty()
    @IsString()
    description: string;

    @ApiProperty()
    @IsNumber()
    size: number;

    @ApiProperty()
    @IsNumber()
    mode: number;

    @ApiProperty()
    @IsArray()
    grid: number[][];
}
