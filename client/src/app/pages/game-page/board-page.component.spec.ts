// import { Component } from '@angular/core';
// import { ComponentFixture, TestBed } from '@angular/core/testing';
// import { PlayAreaComponent } from '@app/components/play-area/play-area.component';
// import { BoardPageComponent } from './board-page.component';

// @Component({
//     selector: 'app-sidebar',
// })
// class MockSidebarComponent {} // Retire la dépendance réelle au module de Routage

// describe('BoardPageComponent', () => {
//     let component: BoardPageComponent;
//     let fixture: ComponentFixture<BoardPageComponent>;

//     beforeEach(async () => {
//         await TestBed.configureTestingModule({
//             imports: [BoardPageComponent],
//         }).compileComponents();

//         TestBed.overrideComponent(BoardPageComponent, {
//             set: {
//                 imports: [MockSidebarComponent, PlayAreaComponent],
//             },
//         });
//     });

//     beforeEach(() => {
//         fixture = TestBed.createComponent(BoardPageComponent);
//         component = fixture.componentInstance;
//         fixture.detectChanges();
//     });

//     it('should create', () => {
//         expect(component).toBeTruthy();
//     });
// });
