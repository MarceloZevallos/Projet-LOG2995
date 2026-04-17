import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastComponent } from '@app/components/toast/toast.component';

@Component({
    selector: 'app-main-page',
    templateUrl: './main-page.component.html',
    styleUrls: ['./main-page.component.scss'],
    imports: [RouterLink, ToastComponent],
})
export class MainPageComponent {
    readonly title: string = 'Glory of the Mystics';
}
