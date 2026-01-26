import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EditorGridComponent } from './editor-grid.component';

describe('EditorGridComponent', () => {
  let component: EditorGridComponent;
  let fixture: ComponentFixture<EditorGridComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditorGridComponent],
    })
    .compileComponents();

    fixture = TestBed.createComponent(EditorGridComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
