import { TestBed } from '@angular/core/testing';
import { LABEL_SPOTS } from './label-spots';
import { PlaceMarker } from './place-marker';

describe('PlaceMarker', () => {
  function open(news: boolean) {
    const fixture = TestBed.createComponent(PlaceMarker);
    for (const [name, value] of Object.entries({
      person: 'Dr Amélie Roux',
      place: 'Survey',
      testId: 'hub-roux',
      news,
      spots: LABEL_SPOTS.survey,
    })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector('button');
    if (!button) throw new Error('no button');
    return { fixture, root, button };
  }

  it('names the person and the place (AC-HUB-002.4)', () => {
    const { root } = open(false);
    expect(root.querySelector('.person')?.textContent).toBe('Dr Amélie Roux');
    expect(root.querySelector('.place')?.textContent).toBe('Survey');
  });

  it('has a sign for news, which is also read out, and not only a colour (AC-HUB-002.2)', () => {
    const { fixture, root, button } = open(true);
    expect(root.querySelector('[data-testid="news"]')?.textContent).toBe('!');
    expect(button.textContent).toContain('new conversation');
    fixture.componentRef.setInput('news', false);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="news"]')).toBeNull();
    expect(button.textContent).not.toContain('new conversation');
  });

  it('is chosen by pressing its point or its label (AC-HUB-002.5)', () => {
    const { fixture, root } = open(true);
    let times = 0;
    fixture.componentInstance.chosen.subscribe(() => times++);
    root.querySelector<HTMLElement>('.point')?.click();
    root.querySelector<HTMLElement>('.place')?.click();
    expect(times).toBe(2);
  });
});
