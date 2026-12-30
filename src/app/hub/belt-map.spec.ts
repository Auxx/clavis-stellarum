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
      ways: root.querySelectorAll('circle.way, path.way').length,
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

  it("leads Asset recovery and Short supply into Shinsei's land, each to its own place (0.7.0)", () => {
    const ends = (['hostileTakeover', 'assetRecovery', 'shortSupply'] as const).map(
      (mission) => open(mission, [], true).end,
    );
    for (const { x, y } of ends) {
      // Where the jungle is drawn.
      expect(x).toBeGreaterThan(262);
      expect(x).toBeLessThan(325);
      expect(y).toBeGreaterThan(60);
      expect(y).toBeLessThan(150);
    }
    expect(new Set(ends.map(({ x, y }) => `${x} ${y}`)).size).toBe(3);
  });

  it('leads The big strike to the hot side, between the two corporations', () => {
    const { end, places } = open('bigStrike', [], true);
    expect(end.x).toBeGreaterThan((places[0]?.x ?? 0) + 60);
    expect(end.x).toBeLessThan(open('hostileTakeover').end.x - 60);
    expect(end.y).toBeLessThan(open('collateral').end.y - 30);
  });

  it("leads both attacks to the same mark on Shinsei's city, from the north and from the south (AC-WAR-011.13)", () => {
    const shock = open('shockTreatment', [], true);
    const gardens = open('throughTheGardens', [], true);
    expect(shock.end).toEqual(gardens.end);
    expect(shock.ways).toBe(2);
    expect(gardens.ways).toBe(2);
    /** The heights of the start of a way, its two bends and its end. */
    const heightsOf = (way: string | null | undefined) =>
      [...(way ?? '').matchAll(/\d+ (\d+)/g)].map(([, y]) => Number(y));
    const [, ...north] = heightsOf(shock.way);
    const [, ...south] = heightsOf(gardens.way);
    expect(north).toHaveLength(3);
    expect(south).toHaveLength(3);
    for (const y of north) expect(y).toBeLessThan(shock.end.y);
    for (const y of south) expect(y).toBeGreaterThan(shock.end.y);
    // Between the places in their land that earlier missions led to.
    expect(shock.end.y).toBeGreaterThan(open('shortSupply').end.y + 20);
    expect(shock.end.y).toBeLessThan(open('assetRecovery').end.y - 20);
  });

  it('keeps the camps that the player holds apart', () => {
    const { places } = open(
      'bigStrike',
      [
        'hotEdge',
        'darkEdge',
        'collateral',
        'hostileTakeover',
        'assetRecovery',
        'shortSupply',
        'shockTreatment',
      ],
      true,
    );
    expect(places).toHaveLength(8);
    for (const [index, one] of places.entries()) {
      for (const other of places.slice(index + 1)) {
        expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(24);
      }
    }
  });

  it('shows no land for the city, which the player holds anyway', () => {
    expect(open('collateral', ['runOnTheBank', 'hostileTakeover'], true).held).toEqual([
      'city',
      'hostileTakeover',
    ]);
  });
});
