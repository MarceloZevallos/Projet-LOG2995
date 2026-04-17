import { CharacterController } from '@app/controllers/character/character.controller';
import { GameController } from '@app/controllers/game/game.controller';
import { LobbyController } from '@app/controllers/lobby/lobby.controller';
import { AdminGateway } from '@app/gateways/admin/admin.gateway';
import { ChatGateway } from '@app/gateways/chat/chat.gateway';
import { LobbyJoinableGameSyncService } from '@app/gateways/lobby/lobby-joinable-game-sync.service';
import { LobbyGateway } from '@app/gateways/lobby/lobby.gateway';
import { Character, CHARACTER_SCHEMA } from '@app/model/database/character';
import { Game, GAME_SCHEMA } from '@app/model/database/game';
import { JOINABLE_GAME_SCHEMA, JoinableGame } from '@app/model/database/joinable-game';
import { CharacterService } from '@app/services/character/character.service';
import { GameService } from '@app/services/game/game.service';
import { LobbyService } from '@app/services/lobby/lobby.service';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { GridVerifier } from './controllers/game/grid.verifier';
import { JoinableGameController } from './controllers/joinable-game/joinable-game.controller';
import { GameGateway } from './gateways/game/game.gateway';
import { JoinGateway } from './gateways/join/join.gateway';
import { JoinableGameService } from './services/joinable-game/joinable-game.service';
import { SanctuaryService } from './services/sanctuary/sanctuary.service';
import { GameSessionService } from './session/game-session.service';

const ENV_FILE_PATHS = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), 'server/.env'),
    join(__dirname, '../../.env'),
    join(__dirname, '../../../.env'),
].filter((envFilePath, index, paths) => existsSync(envFilePath) && paths.indexOf(envFilePath) === index);

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: ENV_FILE_PATHS.length ? ENV_FILE_PATHS : undefined,
        }),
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
    controllers: [CharacterController, GameController, JoinableGameController, LobbyController],
    providers: [
        AdminGateway, JoinGateway, ChatGateway, GameGateway, CharacterService, GameService,
        JoinableGameService, Logger, GridVerifier, LobbyGateway, LobbyService, GameSessionService,
        SanctuaryService, LobbyJoinableGameSyncService,
    ],
})
export class AppModule {}
