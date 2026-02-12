import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EditorSelectorComponent } from './editor-selector.component';

describe('EditorSelectorComponent', () => {
  let component: EditorSelectorComponent;
  let fixture: ComponentFixture<EditorSelectorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditorSelectorComponent],
    })
      .compileComponents();

    fixture = TestBed.createComponent(EditorSelectorComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
