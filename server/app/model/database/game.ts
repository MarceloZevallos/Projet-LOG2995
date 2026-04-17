import { Game as GameInterface, GameObjects } from '@common/game';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Document } from 'mongoose';

export type GameDocument = Game & Document;

@Schema()
export class Game implements GameInterface {
    @ApiProperty()
    @Prop({ required: true })
    name: string;

    @ApiProperty()
    @Prop({ required: true })
    description: string;

    @ApiProperty()
    @Prop({ required: true })
    size: number;

    @ApiProperty()
    @Prop({ required: true })
    mode: number;

    @ApiProperty()
    @Prop({ required: true })
    grid: number[][];

    @ApiProperty()
    @Prop({
        type: {
            spawn: [{ row: Number, col: Number }],
            flag: [{ row: Number, col: Number }],
            attackSanctuaries: [{ row: Number, col: Number }],
            healthSanctuaries: [{ row: Number, col: Number }],
        },
        default: { spawn: [], attackSanctuaries: [], healthSanctuaries: [], flag: [] },
        required: true,
    })
    objects: GameObjects;

    @ApiProperty()
    @Prop({ required: false, index: true })
    listIndex: number;

    @ApiProperty()
    @Prop()
    deletedAt?: Date;

    @ApiProperty()
    @Prop({ default: true })
    isHidden: boolean;

    @ApiProperty()
    _id?: string;

    @Prop({ default: false })
    isDeleted: boolean;

    @ApiProperty()
    @Prop()
    lastModified: Date;

    @ApiProperty()
    @Prop()
    previewImage: string;
}

export const GAME_SCHEMA = SchemaFactory.createForClass(Game);
GAME_SCHEMA.index(
    { name: 1 },
    { unique: true, partialFilterExpression: { deletedAt: { $exists: false } } },
);
