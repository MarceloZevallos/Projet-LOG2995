import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { GAME_NAME_MAX_LENGTH } from './game.dto.constants';
import { GameObjectsDto } from './create-game.dto';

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
    @IsOptional()
    @ValidateNested()
    @Type(() => GameObjectsDto)
    objects?: GameObjectsDto;

    @ApiProperty()
    isDeleted: boolean;
}

export class UpdateVisibilityDto {
    @ApiProperty({ example: true })
    @IsBoolean()
    isHidden: boolean;
}
