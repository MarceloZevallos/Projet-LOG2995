import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsString } from 'class-validator';

const MIN_STAT_VALUE = 6;
const MAX_STAT_VALUE = 8;

interface CharacterStatRollDto {
    base: number;
    dice: string;
}

export class CreateCharacterDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    avatar: string;

    @ApiProperty()
    @IsInt()
    @IsIn([MIN_STAT_VALUE, MAX_STAT_VALUE])
    health: number;

    @ApiProperty()
    @IsInt()
    @IsIn([MIN_STAT_VALUE, MAX_STAT_VALUE])
    speed: number;

    @ApiProperty()
    @IsNotEmpty()
    attack: CharacterStatRollDto;

    @ApiProperty()
    @IsNotEmpty()
    defense: CharacterStatRollDto;
}
