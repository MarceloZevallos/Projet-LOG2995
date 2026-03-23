import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Document, Types } from 'mongoose';

export type CharacterDocument = Character & Document;

type DiceOption = string;

interface CharacterStatRoll {
    base: number;
    dice: DiceOption;
}

@Schema()
export class Character {
    @ApiProperty()
    @Prop({ required: true })
    name: string;

    @ApiProperty()
    @Prop({ required: true })
    avatar: string;

    @ApiProperty()
    @Prop({ required: true })
    health: number;

    @ApiProperty()
    @Prop({ required: true })
    speed: number;

    @ApiProperty()
    @Prop({
        type: {
            base: Number,
            dice: String,
        },
        required: true,
    })
    attack: CharacterStatRoll;

    @ApiProperty()
    @Prop({
        type: {
            base: Number,
            dice: String,
        },
        required: true,
    })
    defense: CharacterStatRoll;

    @ApiProperty()
    @Prop({ type: Types.ObjectId, ref: 'JoinableGame', required: false })
    joinableGame?: Types.ObjectId;

    @ApiProperty()
    @Prop({ required: false })
    playerSocketId?: string;

    @ApiProperty()
    @Prop()
    deletedAt?: Date;

    @Prop({ default: false })
    isDeleted: boolean;

    @ApiProperty()
    _id?: string;
}

export const CHARACTER_SCHEMA = SchemaFactory.createForClass(Character);
