import { provideHttpClient } from '@angular/common/http';
import { enableProdMode, enableProfiling } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { PreloadAllModules, Routes, provideRouter, withHashLocation, withPreloading } from '@angular/router';
import {
    APP_ROUTE_LINKS,
    AppRoutePath,
    ROOT_ROUTE_PATH,
    WILDCARD_ROUTE_PATH,
} from '@app/constants/navigation.constants';
import { AppComponent } from '@app/pages/app/app.component';
import { createChunkReloadStorageKey, installChunkLoadRecovery } from '@app/utils/chunk-load-recovery.util';
import { environment } from './environments/environment';

const CHUNK_RELOAD_STORAGE_KEY = createChunkReloadStorageKey(new URL(import.meta.url).pathname);

if (typeof window !== 'undefined') {
    installChunkLoadRecovery(window, {
        reload: () => window.location.reload(),
        sessionStorage,
        storageKey: CHUNK_RELOAD_STORAGE_KEY,
    });
}

if (environment.production) {
    enableProdMode();
}

const routes: Routes = [
    { path: ROOT_ROUTE_PATH, redirectTo: APP_ROUTE_LINKS.home, pathMatch: 'full' },
    {
        path: AppRoutePath.Home,
        loadComponent: () => import('@app/pages/main-page/main-page.component').then((module) => module.MainPageComponent),
    },
    {
        path: AppRoutePath.BoardCreation,
        loadComponent: () => import('@app/pages/board-creation/board-creation.component').then((module) => module.BoardCreationComponent),
    },
    {
        path: AppRoutePath.Editor,
        loadComponent: () => import('@app/pages/editor-page/editor-page.component').then((module) => module.EditorPageComponent),
    },
    {
        path: AppRoutePath.GameCreation,
        loadComponent: () => import('@app/pages/game-creation-page/game-creation-page.component').then((module) => module.GameCreationPageComponent),
    },
    {
        path: AppRoutePath.Administrator,
        loadComponent: () => import('@app/pages/admin-page/admin-page.component').then((module) => module.AdminPageComponent),
    },
    {
        path: AppRoutePath.Waiting,
        loadComponent: () => import('@app/pages/waiting-page/waiting-page.component').then((module) => module.WaitingPageComponent),
    },
    {
        path: AppRoutePath.JoinGame,
        loadComponent: () => import('@app/pages/join-page/join-page.component').then((module) => module.JoinPageComponent),
    },
    {
        path: AppRoutePath.CharacterCreation,
        loadComponent: () =>
            import('@app/components/character-creation/character-creation.component').then((module) => module.CharacterCreationComponent),
    },
    {
        path: AppRoutePath.Game,
        loadComponent: () => import('@app/pages/game-page/game-page.component').then((module) => module.GamePageComponent),
    },
    {
        path: AppRoutePath.EndGame,
        loadComponent: () => import('@app/pages/end-game-page/end-game-page.component').then((module) => module.EndGamePageComponent),
    },
    { path: WILDCARD_ROUTE_PATH, redirectTo: APP_ROUTE_LINKS.home },
];

if (!environment.production) {
    enableProfiling();
}

bootstrapApplication(AppComponent, {
    providers: [
        provideHttpClient(),
        provideRouter(routes, withHashLocation(), withPreloading(PreloadAllModules)),
    ],
});
