import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTE_LINKS } from '@app/constants/navigation.constants';

@Component({
    selector: 'app-end-game-page',
    imports: [RouterLink],
    templateUrl: './end-game-page.html',
    styleUrl: './end-game-page.scss',
})
export class EndGamePageComponent {
    readonly routeLinks = APP_ROUTE_LINKS;
    readonly title = 'Fin de partie';
    readonly message = 'Cette vue sert maintenant de base, mais elle n est pas encore branchee au routing actuel.';
}
