import { Game } from '@common/game';
import { ReservedAvatar, SelectedAvatar } from '@common/joinable-game';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Document } from 'mongoose';

export type JoinableGameDocument = JoinableGame & Document;

@Schema()
export class JoinableGame {
    @ApiProperty()
    @Prop({ type: Object, required: true })
    game: Game;

    @ApiProperty()
    @Prop({ required: true })
    roomId: string;

    @ApiProperty()
    @Prop({ type: [String], default: [] })
    playerSocketIds: string[];

    @ApiProperty()
    @Prop({type: [String], default: [] })
    characterCreationSocketIds: string[];

    @ApiProperty()
    deletedAt?: Date;

    @Prop({ default: false })
    isDeleted: boolean;

    @ApiProperty()
    _id?: string;

    @ApiProperty()
    @Prop({ type: [Object], default: [] })
    selectedAvatars: SelectedAvatar[];

    @ApiProperty()
    @Prop({ type: [Object], default: [] })
    reservedAvatars: ReservedAvatar[];

    @ApiProperty({ required: false })
    currentPlayers?: number;

    @ApiProperty({ required: false })
    locked?: boolean;
}

export const JOINABLE_GAME_SCHEMA = SchemaFactory.createForClass(JoinableGame);
