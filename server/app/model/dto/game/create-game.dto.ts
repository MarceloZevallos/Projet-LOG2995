import { GAME_NAME_MAX_LENGTH } from '@app/model/dto/game/game.dto.constants';
import { Prop } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';

const ARRAY_MAX_SIZE = 6;

class CoordDto {
    @IsInt()
    @Min(0)
    row: number;

    @IsInt()
    @Min(0)
    col: number;
}

export class GameObjectsDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CoordDto)
    @ArrayMaxSize(ARRAY_MAX_SIZE)
    spawn: CoordDto[];

    @IsArray()
    @IsOptional()
    @ValidateNested({ each: true })
    @Type(() => CoordDto)
    @ArrayMaxSize(ARRAY_MAX_SIZE)
    flag?: CoordDto[];

    @ValidateNested({ each: true })
    @Type(() => CoordDto)
    @ArrayMaxSize(ARRAY_MAX_SIZE)
    attackSanctuaries: CoordDto[];

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CoordDto)
    @ArrayMaxSize(ARRAY_MAX_SIZE)
    healthSanctuaries: CoordDto[];
}
export class CreateGameDto {
    @ApiProperty({ maxLength: GAME_NAME_MAX_LENGTH })
    @IsString()
    @IsNotEmpty()
    @MaxLength(GAME_NAME_MAX_LENGTH)
    @Prop({ required: true })
    name: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    description: string;

    @ApiProperty()
    @IsNumber()
    @IsInt()
    @Min(1)
    @Prop({ required: true })
    size: number;

    @ApiProperty()
    @IsNumber()
    @IsInt()
    @Min(0)
    @Prop({ required: true })
    mode: number;

    @ApiProperty()
    @IsArray()
    @Prop({ required: true })
    grid: number[][];

    @ApiProperty()
    isDeleted: boolean;

    @IsOptional()
    @IsNumber()
    listIndex?: number;

    @ApiProperty()
    isHidden: boolean;

    @ApiProperty()
    lastModified: Date;

    @ApiProperty()
    @ValidateNested()
    @Type(() => GameObjectsDto)
    @Prop({ required: true })
    objects: GameObjectsDto;

    @ApiProperty()
    @IsString()
    @Prop()
    previewImage: string;
}
