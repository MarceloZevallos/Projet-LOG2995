import { CourseController } from '@app/controllers/course/course.controller';
import { DateController } from '@app/controllers/date/date.controller';
import { ExampleController } from '@app/controllers/example/example.controller';
import { GameController } from '@app/controllers/game/game.controller';
import { ChatGateway } from '@app/gateways/chat/chat.gateway';
import { Course, courseSchema } from '@app/model/database/course';
import { Game, GAME_SCHEMA } from '@app/model/database/game';
import { CourseService } from '@app/services/course/course.service';

import { Game, GAME_SCHEMA } from '@app/model/database/game';
import { GameController } from './controllers/game/game.controller';
import { GameService } from './services/game/game.service';

import { DateService } from '@app/services/date/date.service';
import { ExampleService } from '@app/services/example/example.service';
import { GameService } from '@app/services/game/game.service';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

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
            { name: Course.name, schema: courseSchema },
            { name: Game.name, schema: GAME_SCHEMA },
        ]),
    ],
    controllers: [CourseController, DateController, ExampleController, GameController],
    providers: [ChatGateway, CourseService, DateService, ExampleService, GameService, Logger],
})
export class AppModule {}
