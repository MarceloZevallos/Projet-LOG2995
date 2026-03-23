import { provideHttpClient } from '@angular/common/http';
import { enableProdMode, enableProfiling } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Routes, provideRouter, withHashLocation } from '@angular/router';
import { CharacterCreationComponent } from '@app/components/character-creation/character-creation.component';
import {
    APP_ROUTE_LINKS,
    AppRoutePath,
    ROOT_ROUTE_PATH,
    WILDCARD_ROUTE_PATH,
} from '@app/constants/navigation.constants';
import { AdminPageComponent } from '@app/pages/admin-page/admin-page.component';
import { AppComponent } from '@app/pages/app/app.component';
import { BoardCreationComponent } from '@app/pages/board-creation/board-creation.component';
import { EditorPageComponent } from '@app/pages/editor-page/editor-page.component';
import { GameCreationPageComponent } from '@app/pages/game-creation-page/game-creation-page.component';
import { GamePageComponent } from '@app/pages/game-page/game-page.component';
import { JoinPageComponent } from '@app/pages/join-page/join-page.component';
import { MainPageComponent } from '@app/pages/main-page/main-page.component';
import { WaitingPageComponent } from '@app/pages/waiting-page/waiting-page.component';
import { environment } from './environments/environment';

if (environment.production) {
    enableProdMode();
}

const routes: Routes = [
    { path: ROOT_ROUTE_PATH, redirectTo: APP_ROUTE_LINKS.home, pathMatch: 'full' },
    { path: AppRoutePath.Home, component: MainPageComponent },
    { path: AppRoutePath.BoardCreation, component: BoardCreationComponent },
    { path: AppRoutePath.Editor, component: EditorPageComponent },
    { path: AppRoutePath.GameCreation, component: GameCreationPageComponent },
    { path: AppRoutePath.Administrator, component: AdminPageComponent },
    { path: AppRoutePath.Waiting, component: WaitingPageComponent },
    { path: AppRoutePath.JoinGame, component: JoinPageComponent },
    { path: AppRoutePath.CharacterCreation, component: CharacterCreationComponent },
    { path: AppRoutePath.Game, component: GamePageComponent },
    { path: WILDCARD_ROUTE_PATH, redirectTo: APP_ROUTE_LINKS.home },
];

enableProfiling();
bootstrapApplication(AppComponent, {
    providers: [
        provideHttpClient(),
        provideRouter(routes, withHashLocation()),
    ],
});
