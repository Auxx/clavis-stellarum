import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('shows the start screen first and the mission screen after the button is pressed', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-start-screen')).not.toBeNull();
    expect(el.querySelector('app-mission-screen')).toBeNull();

    el.querySelector('button')?.click();
    await fixture.whenStable();
    expect(el.querySelector('app-start-screen')).toBeNull();
    expect(el.querySelector('app-mission-screen')).not.toBeNull();
  });
});
