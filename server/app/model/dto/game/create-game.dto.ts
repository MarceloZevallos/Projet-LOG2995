import { GAME_NAME_MAX_LENGTH } from '@app/model/dto/game/game.dto.constants';
import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsInt, IsNotEmpty, IsNumber, IsString, MaxLength, Min } from 'class-validator';

export class CreateGameDto {
    @ApiProperty({ maxLength: GAME_NAME_MAX_LENGTH })
    @IsString()
    @IsNotEmpty()
    @MaxLength(GAME_NAME_MAX_LENGTH)
    name: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    description: string;

    @ApiProperty()
    @IsNumber()
    @IsInt()
    @Min(1)
    size: number;

    @ApiProperty()
    @IsNumber()
    @IsInt()
    @Min(0)
    mode: number;

    @ApiProperty()
    @IsArray()
    grid: number[][];

    @ApiProperty()
    isDeleted: boolean;
}
