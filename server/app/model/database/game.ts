/*
 * Ce fichier sert à sauvegarder le jeu dans la DB.
 * Fait par Marcelo Zevallos
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';

export type GameDocument = Game & Document

@Schema()
export class Game {
    @ApiProperty()
    @Prop({ required: true, unique: true })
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

    /* future objects (drapeau, personage, choses, etc);*/

    @ApiProperty()
    @Prop({ required: true })
    listIndex: number;

    @ApiProperty()
    @Prop()
    deletedAt?: number;

    @ApiProperty()
    @Prop({ default: 0 })
    visibility: number;

    @ApiProperty()
    _id?: string;
}

export const GameSchema = SchemaFactory.createForClass(Game);
GameSchema.index({ name: 1 }, { unique: true });