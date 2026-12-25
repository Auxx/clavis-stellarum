import { TestBed } from '@angular/core/testing';
import type { ChoiceMission } from '../../game/campaign/missions';
import { BeltMap } from './belt-map';

describe('BeltMap', () => {
  function open(mission: ChoiceMission, won: readonly ChoiceMission[] = []) {
    const fixture = TestBed.createComponent(BeltMap);
    fixture.componentRef.setInput('mission', mission);
    fixture.componentRef.setInput('won', won);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const held = [...root.querySelectorAll<SVGElement>('[data-held]')];
    const middleOf = (circle: Element | null | undefined) => ({
      x: Number(circle?.getAttribute('cx')),
      y: Number(circle?.getAttribute('cy')),
    });
    return {
      held: held.map((place) => place.dataset['held']),
      places: held.map((place) => middleOf(place.querySelector('circle'))),
      end: middleOf(root.querySelector('circle.way')),
      way: root.querySelector('path.way')?.getAttribute('d'),
    };
  }

  it('leads the missions around El Mandato on their own sides', () => {
    const [hot, dark, tower] = [open('hotEdge'), open('darkEdge'), open('collateral')];
    // The hot side is at the top.
    expect(hot.end.y).toBeLessThan(tower.end.y);
    expect(dark.end.y).toBeGreaterThan(tower.end.y);
    expect(new Set([hot.way, dark.way, tower.way]).size).toBe(3);
  });

  it('shows the land that the player holds, where the mission before led', () => {
    expect(open('hotEdge').held).toEqual(['city']);
    const { held, places } = open('collateral', ['darkEdge']);
    expect(held).toEqual(['city', 'darkEdge']);
    expect(places[1]).toEqual(open('darkEdge').end);
  });
});
