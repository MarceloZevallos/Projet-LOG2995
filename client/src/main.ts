import { provideHttpClient } from '@angular/common/http';
import { enableProdMode, enableProfiling, provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { Routes, provideRouter, withHashLocation } from '@angular/router';
import { AppComponent } from '@app/pages/app/app.component';
import { GamePageComponent } from '@app/pages/game-page/game-page.component';
import { MainPageComponent } from '@app/pages/main-page/main-page.component';
import { MaterialPageComponent } from '@app/pages/material-page/material-page.component';
import { GameEditorComponent } from '@app/pages/game-page/game-editor/game-editor.component';
import { GameCreationComponent } from '@app/pages/game-page/game-creation/game-creation.component';
import { environment } from './environments/environment';
import { EditorPageComponent } from '@app/pages/editor-page/editor-page.component';

if (environment.production) {
    enableProdMode();
}

const routes: Routes = [
    { path: '', redirectTo: '/home', pathMatch: 'full' },
    { path: 'home', component: MainPageComponent },
    { path: 'game', component: GamePageComponent },
    { path: 'game-creation', component: GameCreationComponent },
    { path: 'game-editor', component: GameEditorComponent },
    { path: 'material', component: MaterialPageComponent },
    { path: 'editor', component: EditorPageComponent },
    { path: '**', redirectTo: '/home' },
];

enableProfiling();
bootstrapApplication(AppComponent, {
    providers: [
        provideZoneChangeDetection(),
        provideAnimations(),
        provideHttpClient(),
        provideRouter(routes, withHashLocation()),
    ],
});
