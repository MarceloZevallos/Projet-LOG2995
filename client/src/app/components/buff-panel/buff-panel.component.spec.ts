import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BuffPanelComponent } from './buff-panel.component';

describe('BuffPanelComponent', () => {
  let component: BuffPanelComponent;
  let fixture: ComponentFixture<BuffPanelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BuffPanelComponent],
    })
    .compileComponents();

    fixture = TestBed.createComponent(BuffPanelComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
