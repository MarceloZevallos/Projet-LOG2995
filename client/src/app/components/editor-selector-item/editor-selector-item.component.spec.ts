import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EditorSelectorItemComponent } from './editor-selector-item.component';

describe('EditorSelectorItemComponent', () => {
  let component: EditorSelectorItemComponent;
  let fixture: ComponentFixture<EditorSelectorItemComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditorSelectorItemComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EditorSelectorItemComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
