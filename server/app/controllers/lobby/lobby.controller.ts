import { LobbyGateway } from '@app/gateways/lobby/lobby.gateway';
import { Body, Controller, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';

interface LeaveLobbyPayload {
    lobbyId?: string;
    userId?: string;
}

@ApiTags('Lobbies')
@Controller('lobbies')
export class LobbyController {
    constructor(private readonly lobbyGateway: LobbyGateway) {}

    @ApiOkResponse({
        description: 'Acknowledge a leave-lobby request sent during page unload',
    })
    @Post('/leave')
    async leaveLobby(@Body() payload: LeaveLobbyPayload, @Res() response: Response): Promise<void> {
        const { lobbyId, userId } = payload;
        if (typeof lobbyId === 'string' && lobbyId.length > 0 && typeof userId === 'string' && userId.length > 0) {
            await this.lobbyGateway.leaveLobbyExternally(lobbyId, userId);
        }

        response.status(HttpStatus.ACCEPTED).json({ ok: true });
    }
}
