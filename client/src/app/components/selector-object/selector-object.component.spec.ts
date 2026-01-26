import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectorObjectComponent } from './selector-object.component';

describe('SelectorObjectComponent', () => {
  let component: SelectorObjectComponent;
  let fixture: ComponentFixture<SelectorObjectComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectorObjectComponent],
    })
    .compileComponents();

    fixture = TestBed.createComponent(SelectorObjectComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
