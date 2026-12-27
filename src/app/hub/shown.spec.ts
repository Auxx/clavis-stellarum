import {
  ADVANCED_RESEARCH,
  HUB_BUILDINGS,
  NEW_VISIT,
  type Offers,
} from '../../game/campaign/visit';
import { shownOffers, shownVisit } from './shown';

describe('what the hub shows of a visit', () => {
  it('leaves out the bar, upgrades and advanced research, which it has no pictures or texts for', () => {
    const offers: Offers = {
      research: ['strongerWalls', 'tougherVehicles'],
      buildings: HUB_BUILDINGS,
      upgrades: ['clinic'],
      miniGames: ['supplyHack'],
    };
    expect(shownOffers(offers)).toEqual({
      research: ['strongerWalls'],
      buildings: ['clinic', 'workshop', 'market'],
      miniGames: ['supplyHack'],
    });
    const { research, building } = shownVisit({
      ...NEW_VISIT,
      research: Object.keys(ADVANCED_RESEARCH)[0] as 'tougherVehicles',
      building: 'bar',
    });
    expect([research, building]).toEqual([null, null]);
  });

  it('keeps everything else', () => {
    const miniGame = { game: 'supplyHack', won: true } as const;
    expect(
      shownVisit({ ...NEW_VISIT, research: 'fasterPumps', building: 'market', miniGame }),
    ).toEqual({ research: 'fasterPumps', building: 'market', miniGame });
  });
});
