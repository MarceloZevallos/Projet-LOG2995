import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectorObject } from '@app/classes/selector-object';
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
    component.item = new SelectorObject('/path', 'texture', 'display', 'desc', 'Small');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
