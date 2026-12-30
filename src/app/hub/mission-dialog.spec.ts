import { TestBed } from '@angular/core/testing';
import { forcesOf } from '../../game/campaign/forces';
import { type CampaignMission, missionsAfter } from '../../game/campaign/missions';
import type { HubBuilding } from '../../game/campaign/visit';
import { HOSTILE_TAKEOVER } from '../../game/scenarios/hostile-takeover';
import { DIALOGUE } from '../../game/story/dialogue';
import { MissionDialog } from './mission-dialog';
import type { NextMission } from './next-mission';

/** A mission on offer. Not all are in the game yet, so the name is that of another. */
const offer = (mission: CampaignMission, more: Partial<NextMission> = {}): NextMission => ({
  mission,
  harder: false,
  name: DIALOGUE.hotEdge.name,
  briefing: DIALOGUE.hotEdge.briefing,
  seen: false,
  ...more,
});

describe('MissionDialog', () => {
  function open(
    offered: readonly NextMission[],
    current: CampaignMission | null = null,
    won: readonly CampaignMission[] = ['arrivalFee', 'firstInstalment', 'foundation'],
    atRisk: HubBuilding | null = 'clinic',
  ) {
    const fixture = TestBed.createComponent(MissionDialog);
    fixture.componentRef.setInput('offered', offered);
    fixture.componentRef.setInput('current', current);
    fixture.componentRef.setInput('won', won);
    fixture.componentRef.setInput('atRisk', atRisk);
    const heard: string[] = [];
    fixture.componentInstance.briefed.subscribe(({ mission }) => heard.push(`brief ${mission}`));
    fixture.componentInstance.started.subscribe(({ mission }) => heard.push(`start ${mission}`));
    fixture.componentInstance.left.subscribe(() => heard.push('left'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const find = (id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    const press = (id: string) => {
      find(id)?.click();
      fixture.detectChanges();
    };
    const label = (id: string) => find(id)?.textContent.trim();
    const lead = () => root.querySelector('#choice-lead')?.textContent;
    return { root, find, press, label, lead, heard };
  }

  it('says what each mission is called, is about and brings (AC-HUB-009.1)', () => {
    const { find, lead } = open([offer('hotEdge'), offer('darkEdge')]);
    const hot = find('mission-hotEdge')?.textContent;
    expect(hot).toContain('The hot edge');
    expect(hot).toContain('Take a second camp past El Mandato along the hot side');
    expect(hot).toContain('Many flares');
    expect(hot).not.toContain('Harder');
    expect(find('mission-darkEdge')?.textContent).toMatch(/large ice deposit.*Much wildlife/s);
    expect(lead()).toContain('comes back once, harder');
  });

  it('says what has changed in one that comes back, and only there (AC-HUB-009.2)', () => {
    const { find, lead } = open([offer('collateral'), offer('darkEdge', { harder: true })]);
    expect(find('mission-darkEdge')?.textContent).toContain('Harder now: El Mandato have taken');
    expect(find('mission-collateral')?.textContent).not.toContain('Harder');
    expect(lead()).toContain('the mission you turned down');
  });

  it('shows the land held from the choices before, not from the tutorial', () => {
    const { find } = open([offer('collateral'), offer('darkEdge')], null, [
      'foundation',
      'hotEdge',
    ]);
    const held = [
      ...(find('mission-collateral')?.querySelectorAll<SVGElement>('[data-held]') ?? []),
    ];
    expect(held.map((place) => place.dataset['held'])).toEqual(['city', 'hotEdge']);
  });

  describe('for mission 6 (AC-HUB-009.4)', () => {
    const TUTORIAL = ['arrivalFee', 'firstInstalment', 'foundation'] as const;
    const openAfter = (...choices: CampaignMission[]) => {
      const won = [...TUTORIAL, ...choices];
      const offered = missionsAfter(won).map(({ mission, harder }) => offer(mission, { harder }));
      return open(offered, null, won);
    };
    const hasShinsei = (card: Element | null) => card?.querySelector('[data-shinsei]') !== null;

    it('has Hostile takeover and Run on the bank after Collateral, and what the second costs', () => {
      const { root, find, lead } = openAfter('hotEdge', 'collateral');
      const [takeover, bank] = [find('mission-hostileTakeover'), find('mission-runOnTheBank')];
      expect(takeover?.textContent).toContain("take over Shinsei Biotech's water pumps");
      expect(bank?.textContent).toContain('Defend the central city');
      expect(bank?.textContent).toContain(
        'the city holds without you, but the clinic will be damaged',
      );
      expect(root.querySelectorAll('[data-testid="mission-cost"]')).toHaveLength(1);
      expect(lead()).toContain('Shinsei Biotech are in the war now');
      expect(hasShinsei(takeover)).toBe(true);
      expect(hasShinsei(bank)).toBe(true);
    });

    it('has Hostile takeover and the harder Collateral after both edges', () => {
      const { root, find, lead } = openAfter('hotEdge', 'darkEdge');
      expect(root.querySelectorAll('app-choice-card')).toHaveLength(2);
      expect(find('mission-hostileTakeover')).not.toBeNull();
      expect(find('mission-collateral')?.textContent).toContain('Harder now: El Mandato patrol');
      expect(lead()).toContain('the mission you turned down');
    });

    it('is the first with Shinsei on the map', () => {
      expect(hasShinsei(openAfter('hotEdge').find('mission-collateral'))).toBe(false);
    });
  });

  describe('for missions 7 and 8 (AC-HUB-009.5, AC-HUB-009.6)', () => {
    const FIFTH = ['arrivalFee', 'firstInstalment', 'foundation', 'hotEdge', 'collateral'] as const;
    const openAfter = (...choices: CampaignMission[]) => {
      const won = [...FIFTH, ...choices];
      const offered = missionsAfter(won).map(({ mission, harder }) => offer(mission, { harder }));
      const { find, lead } = open(offered, null, won);
      const card = (mission: CampaignMission) => find(`mission-${mission}`)?.textContent;
      return { card, lead };
    };

    it('has the harder Hostile takeover, and Asset recovery', () => {
      const { card, lead } = openAfter('runOnTheBank');
      expect(card('hostileTakeover')).toContain('Harder now: Shinsei Biotech have gene clinics');
      expect(card('assetRecovery')).toContain('Find the workers who fled to Shinsei Biotech');
      expect(card('assetRecovery')).not.toContain('Harder');
      expect(lead()).toContain('the mission you turned down');
    });

    it('has the harder Run on the bank, and what it costs to turn it down again', () => {
      const { card } = openAfter('hostileTakeover');
      expect(card('runOnTheBank')).toContain('Harder now: six waves');
      expect(card('runOnTheBank')).toContain('will be damaged');
    });

    it('has the harder Asset recovery, and The big strike', () => {
      const { card } = openAfter('runOnTheBank', 'hostileTakeover');
      expect(card('assetRecovery')).toContain('Harder now: the workers go back');
      expect(card('bigStrike')).toContain('Drain a huge fuel deposit');
    });

    it('has The big strike and Short supply, and says that neither comes back', () => {
      const { card, lead } = openAfter('runOnTheBank', 'assetRecovery');
      expect(card('bigStrike')).toContain('Drain a huge fuel deposit');
      expect(card('shortSupply')).toContain('Destroy the refineries and harvesters');
      expect(lead()).toContain("won't come back");
    });

    it('does not say that the war is new when mission 7 is chosen', () => {
      const won = ['arrivalFee', 'firstInstalment', 'foundation', 'hotEdge', 'darkEdge'] as const;
      const seventh = [...won, 'hostileTakeover'] as const;
      const offered = missionsAfter(seventh).map(({ mission }) => offer(mission));
      expect(offered.map(({ mission }) => mission)).toEqual(['runOnTheBank', 'assetRecovery']);
      const { lead } = open(offered, null, seventh);
      expect(lead()).toBe('The mission you turn down comes back once, harder.');
    });
  });

  describe('for mission 9 (AC-HUB-009.8)', () => {
    const EIGHTH = [
      'arrivalFee',
      'firstInstalment',
      'foundation',
      'hotEdge',
      'collateral',
      'hostileTakeover',
      'assetRecovery',
      'bigStrike',
    ] as const;
    const openNinth = () => {
      const offered = missionsAfter(EIGHTH).map(({ mission, harder }) =>
        offer(mission, { harder }),
      );
      return open(offered, null, EIGHTH);
    };

    it('has both attacks on the city, a short one by the clock and a long one', () => {
      const { root, find } = openNinth();
      expect(root.querySelectorAll('app-choice-card')).toHaveLength(2);
      const shock = find('mission-shockTreatment')?.textContent;
      expect(shock).toContain('while a great flare turns off its gun turrets');
      expect(shock).toContain('A short, hard fight by the clock');
      expect(shock).toContain('Great flares, which hurt units and turn off your camp too');
      const gardens = find('mission-throughTheGardens')?.textContent;
      expect(gardens).toContain('one camp at a time');
      expect(gardens).toContain('A long advance');
      expect(root.textContent).not.toContain('Harder');
    });

    it("says that both attack the same city, and that the other way won't come back", () => {
      expect(openNinth().lead()).toBe(
        "Two ways to attack the same city. The one you turn down won't come back.",
      );
    });
  });

  it('names the building that would be damaged, in both versions (AC-HUB-009.7, D-5.27)', () => {
    for (const harder of [false, true]) {
      const { root } = open([offer('runOnTheBank', { harder })], null, [], 'bar');
      expect(root.querySelector('[data-testid="mission-cost"]')?.textContent).toContain(
        'but the bar will be damaged',
      );
    }
  });

  it('warns of damage only a player with a building that stands (AC-HUB-012.2)', () => {
    const { root } = open([offer('runOnTheBank')], null, [], null);
    expect(root.querySelector('[data-testid="mission-cost"]')).toBeNull();
  });

  it('lists what the informant knows on the card of its mission, if there is one (AC-HUB-011.4)', () => {
    const forces = forcesOf(HOSTILE_TAKEOVER);
    const { find } = open([offer('hostileTakeover', { forces }), offer('runOnTheBank')]);
    const listOn = (id: string) => find(id)?.querySelector('app-informant-list');
    expect(listOn('mission-hostileTakeover')?.textContent).toContain('tamed beast');
    expect(listOn('mission-runOnTheBank')).toBeNull();
  });

  it('leads to the briefing of the picked one, once one is picked', () => {
    const { find, press, label, heard } = open([offer('hotEdge'), offer('darkEdge')]);
    expect(find('choice-confirm')?.disabled).toBe(true);
    press('mission-hotEdge');
    press('mission-darkEdge');
    expect(find('mission-hotEdge')?.getAttribute('aria-pressed')).toBe('false');
    expect(label('choice-confirm')).toBe('Hear the briefing');
    expect(find('choice-other')).toBeNull();
    press('choice-confirm');
    expect(heard).toEqual(['brief darkEdge']);
  });

  it('starts one whose briefing was heard at once, or tells it again (AC-HUB-003.2)', () => {
    const { press, label, heard } = open(
      [offer('hotEdge', { seen: true }), offer('darkEdge')],
      'hotEdge',
    );
    expect(label('choice-confirm')).toBe('Start mission');
    press('choice-confirm');
    press('choice-other');
    press('choice-cancel');
    expect(heard).toEqual(['start hotEdge', 'brief hotEdge', 'left']);
  });
});
