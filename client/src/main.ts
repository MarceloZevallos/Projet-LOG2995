import { provideHttpClient } from '@angular/common/http';
import { enableProdMode, enableProfiling, provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Routes, provideRouter, withHashLocation } from '@angular/router';
import { AppComponent } from '@app/pages/app/app.component';
// import { BoardPageComponent } from '@app/pages/game-page/board-page.component';
import { MainPageComponent } from '@app/pages/main-page/main-page.component';
import { MaterialPageComponent } from '@app/pages/material-page/material-page.component';
// import { GameEditorComponent } from '@app/pages/board-page/game-editor/game-editor.component';
import { BoardCreationComponent } from '@app/pages/game-page/board-creation/board-creation.component';
import { EditorPageComponent } from '@app/pages/editor-page/editor-page.component';
import { environment } from './environments/environment';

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
    { path: '**', redirectTo: '/home' },
];

enableProfiling();
bootstrapApplication(AppComponent, {
    providers: [
        provideZoneChangeDetection(),
        provideHttpClient(),
        provideRouter(routes, withHashLocation()),
    ],
});
