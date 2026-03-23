import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class SelectedAvatarDto {
    @ApiProperty()
    @IsString()
    @IsOptional()
    previousAvatar?: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    selectedAvatar: string;
}
