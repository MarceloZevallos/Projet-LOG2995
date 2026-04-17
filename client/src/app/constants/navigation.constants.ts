export enum AppRoutePath {
    Home = 'home',
    BoardCreation = 'board-creation',
    Editor = 'editor',
    GameCreation = 'game-creation',
    Administrator = 'administrator',
    Waiting = 'waiting',
    JoinGame = 'join-game',
    CharacterCreation = 'character-creation',
    Game = 'game',
    EndGame = 'end-game',
}

export const ROOT_ROUTE_PATH = '';
export const WILDCARD_ROUTE_PATH = '**';

export const APP_ROUTE_LINKS = {
    home: `/${AppRoutePath.Home}`,
    boardCreation: `/${AppRoutePath.BoardCreation}`,
    editor: `/${AppRoutePath.Editor}`,
    gameCreation: `/${AppRoutePath.GameCreation}`,
    administrator: `/${AppRoutePath.Administrator}`,
    waiting: `/${AppRoutePath.Waiting}`,
    joinGame: `/${AppRoutePath.JoinGame}`,
    characterCreation: `/${AppRoutePath.CharacterCreation}`,
    game: `/${AppRoutePath.Game}`,
    endGame: `/${AppRoutePath.EndGame}`,
} as const;

export function toRouteLink(route: AppRoutePath): string {
    return `/${route}`;
}
