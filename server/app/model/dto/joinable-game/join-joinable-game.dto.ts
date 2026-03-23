import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class JoinJoinableGameDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    playerSocketId: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    selectedAvatar: string;
}
