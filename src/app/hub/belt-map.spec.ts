import { TestBed } from '@angular/core/testing';
import type { ChoiceMission } from '../../game/campaign/missions';
import { BeltMap } from './belt-map';

describe('BeltMap', () => {
  function open(mission: ChoiceMission, won: readonly ChoiceMission[] = [], war = false) {
    const fixture = TestBed.createComponent(BeltMap);
    fixture.componentRef.setInput('mission', mission);
    fixture.componentRef.setInput('won', won);
    fixture.componentRef.setInput('war', war);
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
      head: root.querySelector('path.head')?.getAttribute('d'),
      hasShinsei: root.querySelector('[data-shinsei]') !== null,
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

  it("shows Shinsei's land in the east once they are in the war", () => {
    expect(open('collateral').hasShinsei).toBe(false);
    expect(open('collateral', ['hotEdge', 'darkEdge'], true).hasShinsei).toBe(true);
  });

  it('leads Hostile takeover to them, and Run on the bank from them to the city', () => {
    const takeover = open('hostileTakeover', [], true);
    const bank = open('runOnTheBank', [], true);
    const [city] = takeover.places;
    const startOf = (way: string | null | undefined) => Number(/^M(\d+)/.exec(way ?? '')?.[1]);
    // East of what El Mandato and the camps past them hold.
    expect(takeover.end.x).toBeGreaterThan(open('darkEdge').end.x + 20);
    expect(takeover.head).toBeUndefined();
    expect(startOf(takeover.way)).toBeLessThan(80);
    expect(startOf(bank.way)).toBeGreaterThan(250);
    expect(Math.abs(startOf(bank.head) - (city?.x ?? 0))).toBeLessThan(30);
  });

  it('shows no land for the city, which the player holds anyway', () => {
    expect(open('collateral', ['runOnTheBank', 'hostileTakeover'], true).held).toEqual([
      'city',
      'hostileTakeover',
    ]);
  });
});
