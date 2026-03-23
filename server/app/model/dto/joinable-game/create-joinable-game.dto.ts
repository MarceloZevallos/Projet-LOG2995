import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Game } from '@common/game';
import { SelectedAvatar } from '@common/joinable-game';

export class CreateJoinableGameDto {
    @ApiProperty()
    @ValidateNested()
    @Type(() => Object)
    @IsNotEmpty()
    game: Game;

    @ApiProperty()
    @IsArray()
    @IsNotEmpty()
    playerSocketIds: string[];

    @ApiProperty()
    @IsOptional()
    @IsString()
    roomId: string;

    @ApiProperty()
    @IsNotEmpty()
    @IsArray()
    selectedAvatars: SelectedAvatar[];
}