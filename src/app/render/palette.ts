/**
 * The colours of the map, taken from the art set (`prototypes/art-set/`). It has
 * no substrate field or ice, so those start from the load of its harvester and
 * the glass of its factory.
 */
export const PALETTE = {
  /** Around the map, when it is zoomed out so far that it doesn't fill the screen. */
  outsideMap: '#2b2019',
  /** Laid over whatever is under a shadow. */
  shadow: 'rgba(60,32,10,.28)',

  ground: '#dbae6c',
  duneLight: '#e2b878',
  duneDark: '#d3a463',
  rippleLight: 'rgba(255,228,176,.5)',
  rippleDark: 'rgba(166,112,52,.34)',
  grainLight: 'rgba(255,236,196,.55)',
  grainDark: 'rgba(130,82,34,.35)',
  stone: '#a57d4e',
  stoneLight: '#efcf9c',

  rockSide: '#6d6056',
  rock: '#94877a',
  rockTop: '#a09386',
  rockCrack: 'rgba(80,68,58,.45)',

  substrateEdge: '#c08a50',
  substrate: '#a8683c',
  crystal: '#c9561f',
  crystalLight: '#f79a4a',

  iceEdge: '#8db9cc',
  ice: '#bfe0ee',
  iceLight: '#e4f4fa',
  iceCrack: 'rgba(92,145,170,.55)',
} as const;
