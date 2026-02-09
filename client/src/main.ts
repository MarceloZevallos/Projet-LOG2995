import { provideHttpClient } from '@angular/common/http';
import { enableProdMode, enableProfiling } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Routes, provideRouter, withHashLocation } from '@angular/router';
import { AdminPageComponent } from '@app/pages/admin-page/admin-page.component';
import { AppComponent } from '@app/pages/app/app.component';
import { BoardCreationComponent } from '@app/pages/board-creation/board-creation.component';
import { CreateGamePageComponent } from '@app/pages/create-game-page/create-game-page.component';
import { EditorPageComponent } from '@app/pages/editor-page/editor-page.component';
import { GameCreationPageComponent } from '@app/pages/game-creation-page/game-creation-page.component';
// import { GamePageComponent } from '@app/pages/game-page/game-page.component';
import { MainPageComponent } from '@app/pages/main-page/main-page.component';
import { WaitingPageComponent } from '@app/pages/waiting-page/waiting-page.component';
import { environment } from './environments/environment';

if (environment.production) {
    enableProdMode();
}

const routes: Routes = [
    { path: '', redirectTo: '/home', pathMatch: 'full' },
    { path: 'home', component: MainPageComponent },
    { path: 'board-creation', component: BoardCreationComponent },
    { path: 'editor', component: EditorPageComponent },
    { path: 'game-creation', component: GameCreationPageComponent },
    { path: 'administrator/game-creation', component: CreateGamePageComponent },
    { path: 'administrator', component: AdminPageComponent },
    { path: 'waiting', component: WaitingPageComponent },
    { path: '**', redirectTo: '/home' },
];

enableProfiling();
bootstrapApplication(AppComponent, {
    providers: [
        provideHttpClient(),
        provideRouter(routes, withHashLocation()),
    ],
});
