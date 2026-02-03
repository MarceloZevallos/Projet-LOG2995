import { provideHttpClient } from '@angular/common/http';
import { enableProdMode, enableProfiling, provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Routes, provideRouter, withHashLocation } from '@angular/router';
import { AdminPageComponent } from '@app/pages/admin-page/admin-page.component';
import { AppComponent } from '@app/pages/app/app.component';

import { BoardCreationComponent } from '@app/pages/game-page/board-creation/board-creation.component';
import { EditorPageComponent } from '@app/pages/editor-page/editor-page.component';
import { GameCreationPageComponent } from '@app/pages/game-creation-page/game-creation-page.component';
// import { GamePageComponent } from '@app/pages/game-page/game-page.component';
import { MainPageComponent } from '@app/pages/main-page/main-page.component';
import { MaterialPageComponent } from '@app/pages/material-page/material-page.component';
import { WaitingPageComponent } from '@app/pages/waiting-page/waiting-page.component';
import { environment } from './environments/environment';
import { CreateGamePageComponent } from '@app/pages/create-game-page/create-game-page.component';

if (environment.production) {
    enableProdMode();
}

const routes: Routes = [
    { path: '', redirectTo: '/home', pathMatch: 'full' },
    { path: 'home', component: MainPageComponent },
    // { path: 'game', component: BoardPageComponent },
    { path: 'board-creation', component: BoardCreationComponent },
    // { path: 'game-editor', component: GameEditorComponent },
    { path: 'material', component: MaterialPageComponent },
    { path: 'editor', component: EditorPageComponent },
    { path: 'game-creation', component: GameCreationPageComponent },
    { path: 'administrator', component: AdminPageComponent },
    { path: 'waiting', component: WaitingPageComponent },
    { path: '**', redirectTo: '/home' },
    { path: 'administrator/game-creation', component: CreateGamePageComponent },
];

enableProfiling();
bootstrapApplication(AppComponent, {
    providers: [
        provideZoneChangeDetection(),
        provideHttpClient(),
        provideRouter(routes, withHashLocation()),
    ],
});
