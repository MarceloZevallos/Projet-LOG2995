import { GAME_NAME_MAX_LENGTH } from '@app/model/dto/game/game.dto.constants';
import { Game as GameInterface } from '@common/game';
import { Prop } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsNotEmpty, IsNumber, IsString, MaxLength, Min, ValidateNested } from 'class-validator';

class StartPointDto {
    @IsInt() @Min(0)
    row: number;

    @IsInt() @Min(0)
    col: number;
}
const ARRAY_MAX_SIZE = 4;
export class CreateGameDto implements GameInterface {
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

    @ApiProperty()
    @IsNumber()
    listIndex: number;

    @ApiProperty()
    isHidden: boolean;

    @ApiProperty()
    lastModified: Date;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => StartPointDto)
    @ArrayMaxSize(ARRAY_MAX_SIZE)
    @Prop({ required: true })
    startPoints: StartPointDto[];

    @ApiProperty()
    @IsString()
    @Prop()
    previewImage: string;
}
