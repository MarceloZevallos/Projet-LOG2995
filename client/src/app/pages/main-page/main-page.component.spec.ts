import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MainPageComponent } from '@app/pages/main-page/main-page.component';

describe('MainPageComponent', () => {
    let component: MainPageComponent;
    let fixture: ComponentFixture<MainPageComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [MainPageComponent],
            providers: [provideRouter([])],
        }).compileComponents();

        fixture = TestBed.createComponent(MainPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it("should have as title 'Glory of the Mystics'", () => {
        expect(component.title).toEqual('Glory of the Mystics');
    });

    it('should open and close the animation popup', () => {
        expect(component.isAnimationPopupOpen).toBeFalse();

        component.openAnimationPopup();
        expect(component.isAnimationPopupOpen).toBeTrue();

        component.closeAnimationPopup();
        expect(component.isAnimationPopupOpen).toBeFalse();
    });
});
