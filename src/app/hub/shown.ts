import {
  type BasicResearch,
  type HubBuilding,
  type Offers,
  type Research,
  RESEARCH,
  RESEARCH_BUILDINGS,
  type ResearchBuilding,
  type Visit,
} from '../../game/campaign/visit';

/**
 * What the hub can show of a visit. The rules know more: the bar, upgrades and advanced research, which
 * the hub leaves out until it has them too (plan 0.6.0-12), and nobody can choose before that.
 */
export interface ShownOffers extends Pick<Offers, 'miniGames'> {
  readonly research: readonly BasicResearch[];
  readonly buildings: readonly ResearchBuilding[];
}
export interface ShownVisit extends Pick<Visit, 'miniGame'> {
  readonly research: BasicResearch | null;
  readonly building: ResearchBuilding | null;
}

const isBasic = (id: Research): id is BasicResearch => Object.hasOwn(RESEARCH, id);
const givesResearch = (id: HubBuilding): id is ResearchBuilding =>
  RESEARCH_BUILDINGS.some((other) => other === id);

export const shownResearch = (research: readonly Research[]): readonly BasicResearch[] =>
  research.filter(isBasic);

export const shownBuildings = (buildings: readonly HubBuilding[]): readonly ResearchBuilding[] =>
  buildings.filter(givesResearch);

export function shownOffers({ research, buildings, miniGames }: Offers): ShownOffers {
  return {
    research: shownResearch(research),
    buildings: shownBuildings(buildings),
    miniGames,
  };
}

export function shownVisit({ research, building, miniGame }: Visit): ShownVisit {
  return {
    research: research && isBasic(research) ? research : null,
    building: building && givesResearch(building) ? building : null,
    miniGame,
  };
}
