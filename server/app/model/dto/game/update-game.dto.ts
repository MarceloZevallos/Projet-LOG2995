import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { GAME_NAME_MAX_LENGTH } from './game.dto.constants';

export class UpdateGameDto {
    @ApiProperty({ maxLength: GAME_NAME_MAX_LENGTH })
    @IsString()
    @IsOptional()
    @IsNotEmpty()
    @MaxLength(GAME_NAME_MAX_LENGTH)
    name: string;

    @ApiProperty()
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    description?: string;

    @ApiProperty()
    @IsOptional()
    @IsNumber()
    size: number;

    @ApiProperty()
    @IsOptional()
    @IsNumber()
    mode: number;

    @ApiProperty()
    @IsOptional()
    @IsArray()
    grid: number[][];

    @ApiProperty()
    isDeleted: boolean;
}

export class UpdateVisibilityDto {
    @ApiProperty({ example: true })
    @IsBoolean()
    isHidden: boolean;
}
