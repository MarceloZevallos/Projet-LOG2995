import { DateController } from '@app/controllers/date/date.controller';
import { GameController } from '@app/controllers/game/game.controller';
import { AdminGateway } from '@app/gateways/admin/admin.gateway';
import { ChatGateway } from '@app/gateways/chat/chat.gateway';
import { Game, GAME_SCHEMA } from '@app/model/database/game';

import { DateService } from '@app/services/date/date.service';
import { GameService } from '@app/services/game/game.service';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { GridVerifier } from './controllers/game/grid.verifier';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: async (config: ConfigService) => ({
                uri: config.get<string>('DATABASE_CONNECTION_STRING'), // Loaded from .env
            }),
        }),
        MongooseModule.forFeature([
            { name: Game.name, schema: GAME_SCHEMA },
        ]),
    ],
    controllers: [DateController, GameController],
    providers: [AdminGateway, ChatGateway, DateService, GameService, Logger, GridVerifier],
})
export class AppModule {}
