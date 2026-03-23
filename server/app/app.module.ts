import { CharacterController } from '@app/controllers/character/character.controller';
import { GameController } from '@app/controllers/game/game.controller';
import { AdminGateway } from '@app/gateways/admin/admin.gateway';
import { ChatGateway } from '@app/gateways/chat/chat.gateway';
import { LobbyGateway } from '@app/gateways/lobby.gateway';
import { Character, CHARACTER_SCHEMA } from '@app/model/database/character';
import { Game, GAME_SCHEMA } from '@app/model/database/game';
import { JOINABLE_GAME_SCHEMA, JoinableGame } from '@app/model/database/joinable-game';
import { CharacterService } from '@app/services/character/character.service';
import { GameService } from '@app/services/game/game.service';
import { LobbyService } from '@app/services/lobby.service';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { GridVerifier } from './controllers/game/grid.verifier';
import { JoinableGameController } from './controllers/joinable-game/joinable-game.controller';
import { GameGateway } from './gateways/game/game.gateway';
import { JoinGateway } from './gateways/join/join.gateway';
import { JoinableGameService } from './services/joinable-game/joinable-game.service';
import { GameSessionService } from './session/game-session.service';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: async (config: ConfigService) => ({
                uri: config.get<string>('DATABASE_CONNECTION_STRING'),
            }),
        }),
        MongooseModule.forFeature([
            { name: Character.name, schema: CHARACTER_SCHEMA },
            { name: Game.name, schema: GAME_SCHEMA },
            { name: JoinableGame.name, schema: JOINABLE_GAME_SCHEMA },
        ]),
    ],
    controllers: [CharacterController, GameController, JoinableGameController],
    providers: [
        AdminGateway, JoinGateway, ChatGateway, GameGateway, CharacterService, GameService,
        JoinableGameService, Logger, GridVerifier, LobbyGateway, LobbyService, GameSessionService,
    ],
})
export class AppModule {}
