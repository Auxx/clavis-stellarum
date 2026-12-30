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

  rockSide: '#6d6056',
  rock: '#94877a',
  rockTop: '#a09386',
  rockCrack: 'rgba(80,68,58,.45)',

  /** The shade that is shelter, darker than `shadow`, and its edge. */
  shade: 'rgba(38,22,30,.42)',
  shadeEdge: 'rgba(38,22,30,.2)',

  wreckSide: '#5d564b',
  wreck: '#a39b8c',
  wreckLight: '#cfc8ba',
  wreckRib: '#7d7568',
  wreckSeam: 'rgba(64,58,50,.5)',
  wreckHole: '#3b2f28',
  wreckEngine: '#33291f',
  wreckFin: '#6b6458',
  wreckScrap: '#8f877a',
  /** The burnt ground round a wreck. */
  wreckGround: 'rgba(66,42,24,.2)',

  substrateEdge: '#c08a50',
  substrate: '#a8683c',
  crystal: '#c9561f',
  crystalLight: '#f79a4a',

  iceEdge: '#8db9cc',
  ice: '#bfe0ee',
  iceLight: '#e4f4fa',
  iceCrack: 'rgba(92,145,170,.55)',

  /** The fuel deposit: the burnt ground, and the fuel on it, in the colour of what a capacitor bank holds. */
  depositEdge: 'rgba(66,42,24,.45)',
  depositBed: '#5b4030',
  depositCrack: 'rgba(30,20,14,.5)',
  fuelEdge: '#c9811c',
  fuel: '#f2b430',
  fuelLight: '#ffe07a',

  /** The ring and corners of the pickup point, painted on the ground. */
  groundPaint: '#e9dcae',
  /** The mound of a nest, thinning out round it, and its hole. */
  nestSand: 'rgba(166,112,52,.5)',
  nestMound: '#c08a50',
  nestRim: '#6b4226',
  nestHole: '#2b1a14',

  /** What vehicles leave on the ground. Tyre marks get their opacity as they are drawn. */
  tyreMark: '#5e3a1a',
  scorchPatch: 'rgba(66,42,24,.13)',
  scorch: 'rgba(56,36,22,.24)',
  scorchCore: 'rgba(34,24,17,.32)',

  /** Where a head office stood: what is burnt, and what is under the pieces that lie there. */
  ruinGround: 'rgba(40,28,22,.45)',
  ruinRubble: 'rgba(28,20,16,.55)',
} as const;

/**
 * The open ground, by whether the map is near the dark side (D-43.10). There it is moss, in lighter
 * colours than are seen, because `DUSK_TINT` lies over it.
 */
export const GROUND_INK = {
  sand: {
    ground: '#dbae6c',
    duneLight: '#e2b878',
    duneDark: '#d3a463',
    rippleLight: 'rgba(255,228,176,.5)',
    rippleDark: 'rgba(166,112,52,.34)',
    grainLight: 'rgba(255,236,196,.55)',
    grainDark: 'rgba(130,82,34,.35)',
    stone: '#a57d4e',
    stoneLight: '#efcf9c',
  },
  moss: {
    ground: '#7e923b',
    duneLight: '#91a849',
    duneDark: '#6b7d2e',
    rippleLight: 'rgba(168,196,110,.5)',
    rippleDark: 'rgba(38,56,22,.4)',
    grainLight: 'rgba(168,196,110,.7)',
    grainDark: 'rgba(38,56,22,.45)',
    stone: '#74753b',
    stoneLight: '#d8de8b',
  },
} as const;

/**
 * The plants of a jungle (AC-MAP-005.1, AC-MAP-005.2). Their leaves are drawn on the ground, so they are
 * lighter here than they are seen, as `GROUND_INK.moss` is. The glow lies over the dusk, as it is.
 */
export const JUNGLE_INK = {
  /** The thicket from below: the side of it, its floor and three layers of leaves. */
  side: '#0b2f3e',
  floor: '#134558',
  leafDark: '#1b5d74',
  leaf: '#277c95',
  leafLight: '#3f9cb4',
  /** The small plants on open ground. */
  sprout: '#22738c',
  sproutLight: '#3c98b0',
  /** The two colours of the glow. */
  glow: ['#1f92ba', '#4a7cf0'],
} as const;

/** The houses and gardens of a settlement (AC-WAR-006.4). */
export const SETTLEMENT_INK = {
  /** The trodden ground between the houses, and the fence round it. */
  yard: '#8d8a62',
  yardEdge: '#5d5c40',
  fence: '#d8c49a',
  /** Each house has a roof of two slopes, and a wall below it with lit windows. */
  wall: '#b08d66',
  window: '#ffe9a8',
  door: '#4a3526',
  roofs: [
    ['#d98f62', '#b56f48'],
    ['#b4c6bd', '#8da298'],
    ['#e3c48c', '#bf9d66'],
  ],
  chimney: '#5a4c40',
  /** The beds, and what grows on them. */
  soil: '#3a2b22',
  crop: '#7cc562',
  cropLight: '#bfe68c',
  fruit: '#e8a04a',
} as const;

/** What grows in the beds of Shinsei's city: each plant, and its side in the light. */
export const GARDEN_INK = {
  soil: '#3a2b22',
  shrub: ['#4f9a4a', '#7cc562'],
  fern: ['#277c95', '#3f9cb4'],
} as const;

/** The houses and glasshouses of Shinsei's city (AC-WAR-011.4). They stand on a pavement. */
export const CITY_INK = {
  pavement: '#a9a48f',
  kerb: '#7f7a68',
  /** The walls below the roofs, and what is in them. */
  wall: '#8f8a7b',
  window: '#ffe9a8',
  dark: '#3f4640',
  door: '#4a3526',
  /** The two slopes of a roof, or the flat roof of a block and its edge. */
  roofs: [
    ['#cfd6c6', '#a7b3a4'],
    ['#8fb3a0', '#6b9280'],
    ['#c9b58d', '#a59068'],
  ],
  vent: '#77786d',
  /** The frame of a glasshouse, its glass, and the glass on the side of the light. */
  frame: '#dcdccb',
  frameSide: '#6f7a70',
  glass: '#6fa695',
  glassLight: '#9cc9b6',
  shine: 'rgba(226,240,226,.4)',
} as const;

/** The fog over what the player doesn't see, as red, green and blue. The same as `outsideMap`. */
export const FOG_INK = [43, 32, 25] as const;

/**
 * The colours of units, taken from the art set. Each faction has three shades
 * (D-9.4): the lightest for what catches the light, the darkest for what is in
 * its own shade.
 */
export const FACTION_SHADES = {
  blue: ['#7db8f0', '#3a86d6', '#245c9c'],
  red: ['#ff9c86', '#e2513f', '#a02f27'],
  green: ['#97f0c4', '#1cb277', '#0b6648'],
} as const;

/**
 * The same for every side. Wildlife is plum, unlike any faction, and carries the crystals of
 * the substrate fields (D-33.2), whose colours are in `PALETTE`.
 */
export const SIDE_SHADES = {
  ...FACTION_SHADES,
  wildlife: ['#8d6a80', '#5f4058', '#3b2638'],
} as const;

/** The mark of an enemy. Wildlife's is lighter than its shell, or it wouldn't show on `markUnder`. */
export const MARK_INK = {
  blue: FACTION_SHADES.blue[1],
  red: FACTION_SHADES.red[1],
  green: FACTION_SHADES.green[1],
  wildlife: '#c79bb8',
} as const;

/** What the buildings of the central city are made of, as the hub shows them (AC-WAR-003.4). */
export const CITY_ROOF = {
  steel: '#8d8a94',
  pale: '#efe9dd',
  cool: '#8fe8e0',
  brick: '#b0623f',
  brickLight: '#e0935c',
  brickDark: '#6b3d3c',
  cloth: '#e9dcc6',
  clothOrange: '#d8703a',
  wood: '#a96b58',
  plum: '#5e3a4a',
  plumLight: '#7a4d5c',
  awning: '#8c3f35',
} as const;

/** The neutral parts of vehicles and soldiers. */
export const UNIT_INK = {
  dark: '#403a32',
  stone: '#7d7568',
  mid: '#6b6458',
  light: '#e9e4d8',
  pale: '#d8d1c3',
  track: '#3b3731',
  /** Brighter than in the art set, so that tracks and wheels are seen to turn from afar. */
  tread: '#a39b8c',
  muzzle: '#5a5348',
  glass: '#d6eef8',
  skin: '#e8b98d',
  olive: '#5f6b4a',
  amber: '#f0b93a',
  load: '#c9561f',
  /** The bed under the load at the lightest of its pulse. */
  loadGlow: '#dd6f30',
  loadLight: '#f79a4a',
  /** Under the mark of an enemy. */
  markUnder: '#33241a',
} as const;

/**
 * What Shinsei grows and steers (D-53.7): hides of slate, unlike the plum of wildlife and the
 * shades of any faction, and the light of implants.
 */
export const BEAST_INK = {
  dark: '#30363e',
  hide: '#56606b',
  light: '#8e9aa6',
  implant: '#dcfff0',
} as const;

/** The neutral parts of buildings, from the art set. */
export const BUILDING_INK = {
  padEdge: '#b9b1a3',
  pad: '#cac2b5',
  wall: '#d3ccbe',
  roof: '#e9e4d8',
  side: '#7d7568',
  window: '#bfe0ee',
  /** The waves in the dome of a water pump, on `window`. */
  wave: '#5b9dbd',
  dark: '#403a32',
  mid: '#6b6458',
  pale: '#cfc8ba',
  hazard: '#f0b93a',
  load: '#c9561f',
  loadLight: '#f79a4a',
  /** What a capacitor bank holds, in its dark cells, and the frame and tick of a full one. */
  cell: '#2f2a24',
  charge: '#ffc83d',
  full: '#fffbea',
  scaffold: '#8f877a',
  /** The lights of a building, by how much fuel it gets. */
  lamp: '#ffdf87',
  lampDim: '#b08a3c',
  lampOff: '#3a352e',
  /** Laid over a building that is slowed or stopped. */
  dim: '#2a2018',
} as const;

/** The light that moves along the stripe of a fuel plant: at its ends, and in its middle. */
export const PLANT_LIGHT = {
  blue: ['rgba(206,228,233,0)', 'rgba(206,228,233,1)'],
  red: ['rgba(233,216,200,0)', 'rgba(233,216,200,1)'],
  green: ['rgba(214,233,220,0)', 'rgba(214,233,220,1)'],
} as const;

/**
 * Shadows are drawn as solid silhouettes and laid over the ground at this
 * opacity, so that shapes overlapping within one shadow don't make it darker. It matches
 * `PALETTE.shadow`.
 */
export const SHADOW_INK = '#3c200a';
export const SHADOW_OPACITY = 0.28;

/**
 * What the interface draws over the map: marks for orders, the selection box and what is selected.
 * Nothing is brighter than the text of the interface, so that flashes and explosions are (D-35.1).
 */
export const INTERFACE_INK = {
  move: '#d6e5e9',
  attack: '#ff6a4d',
  /** Where a goal is, and the arrow that points there. */
  goal: '#ffd24d',
  /** Under a mark, so that it shows on light ground too. */
  under: 'rgba(51,36,26,.75)',
  boxEdge: '#d6e5e9',
  boxFill: 'rgba(214,229,233,.16)',
  /** The ring under a selected unit. */
  select: '#d6e5e9',
  /** The disc under a busy building's spinner, and the arc that turns on it. */
  busyDisc: 'rgba(33,24,17,.8)',
  busyArc: '#e9dcae',
  /** The bolt on a building that is short of fuel, which stands on `busyDisc` (AC-ECO-004.7). */
  noFuelBolt: '#ffd24d',
  /** The arrowheads on what an overcharge helps, which stand on `busyDisc` too (AC-BLD-008.5). */
  overcharge: '#a6e4ff',
  healthGood: '#7bd96b',
  healthHurt: '#f0b93a',
  healthBad: '#ff6a4d',
  /** A tile where a building may go, and one where it can't. */
  allowed: 'rgba(123,217,107,.45)',
  blocked: 'rgba(255,106,77,.55)',
  blockedCross: '#e9dbd8',
  /** The border round a building's place, if it may go there and if it can't. */
  allowedEdge: '#1d7a2f',
  blockedEdge: '#a32c17',
  /** The ground where the building that is being placed can go. */
  ground: 'rgba(110,235,110,.28)',
  /** The area where a building allows construction. */
  areaFill: 'rgba(214,229,233,.1)',
  areaEdge: 'rgba(214,229,233,.85)',
  /** The line round where red's broadcast tower helps red's units. */
  towerReach: '#ff9c86',
  /** The same for green's gene clinic and its living units. */
  clinicReach: '#97f0c4',
  /** The ring as far as a shield reaches, and the flash where it stops a hit (AC-UNT-017.8). */
  shield: '#8fd0f5',
  shieldHit: '#e4e9ea',
  /** The plus over a unit that is healing, which stands on `busyDisc` (AC-UNT-013.2). */
  healing: '#dcfff0',
  /** The way round the sign over workers that a change of sides has yet to go. */
  workersTrack: 'rgba(214,229,233,.35)',
} as const;

/** The heat over a unit that a flare is hurting (AC-ECO-006.4). */
export const FLARE_INK = {
  heat: '#e9dcae',
  /** Under each line of heat, so that it shows on light ground too. */
  heatUnder: 'rgba(51,36,26,.75)',
} as const;

/** A repair that is going on (AC-UNT-008.6). Its sign stands on `INTERFACE_INK.busyDisc`. */
export const REPAIR_INK = {
  spark: '#e9d884',
  /** Under each spark, so that it shows on light ground too. */
  sparkUnder: 'rgba(51,36,26,.75)',
  sign: '#e9dcae',
} as const;

/** The ring over a building that is being hijacked (AC-UNT-010.2): what is done, and the rest. */
export const HIJACK_INK = {
  done: '#8fd0f5',
  rest: 'rgba(33,24,17,.8)',
} as const;

/** The outlines of how far the selected units and buildings see and reach, in the debug panel. */
export const RANGE_INK = {
  sight: '#2fc43f',
  reach: '#f2321f',
} as const;

/** Shots in flight: the tracer of a gun, and a rocket with its trail of smoke. */
export const SHOT_INK = {
  tracer: '#fff1b8',
  rocket: '#f79a4a',
  trail: '#e9e4d8',
  /** Under each, so that it shows on light ground too. */
  under: 'rgba(51,36,26,.6)',
} as const;

/** A shell in the air, and the sign on the ground where it will land (AC-UNT-012.6). */
export const SHELL_INK = {
  shell: '#403a32',
  tip: '#fff1b8',
  sign: '#ff6a4d',
  /** Under the sign and round the shell, so that both show on light and dark ground. */
  under: 'rgba(51,36,26,.75)',
  edge: '#e9e4d8',
} as const;

/** The arc bot's charge and its shots (REQ-UNT-009). */
export const ARC_INK = {
  core: '#f2fbff',
  glow: '#9fe3ff',
} as const;

/** The flash at a muzzle that fires. */
export const FLASH_INK = '#ffd257';

/** The explosion where a unit is destroyed: the fireball and its bright middle. */
export const EXPLOSION_INK = {
  fire: '#f2702e',
  core: '#fff1b8',
} as const;

/**
 * The minimap (REQ-RAD-002), after its prototype. The ground is in `GROUND_INK`. Rock, substrate, ice
 * and ground differ in how light they are too, so that they can be told apart without colours.
 */
export const MINIMAP_INK = {
  /** What the player hasn't discovered. */
  undiscovered: '#1c1614',
  rock: '#62584f',
  /** Much darker than rock and any ground, but not as dark as what isn't discovered. */
  thicket: '#0a3340',
  substrate: '#c8652f',
  ice: '#b5dcee',
  shelter: '#a9804c',
  /** The houses and glasshouses of a city, between thicket and rock in how light they are. */
  house: '#4b3d49',
  /** The fuel deposit, lighter than ice, so that it stands out from any ground. */
  fuel: '#ffee58',
  /** On moss, which is darker than sand and as light as the two above. */
  substrateOnMoss: '#f79a4a',
  shelterOnMoss: '#4a3b26',
  houseOnMoss: '#c4c2b4',
  /** Round every mark, and the middle of an enemy's building. */
  edge: '#14181f',
  units: { blue: '#2f86e6', red: '#ff5a45', green: '#1fc98a', wildlife: '#e3b6d4' },
  buildings: { blue: '#2f86e6', red: '#ff5a45', green: '#1fc98a' },
  /** The outline of a ruin, which belongs to nobody. */
  ruin: '#cfc8ba',
  /** The frame round what is on the screen, and the dark line under it. */
  view: '#e9e9e9',
  viewUnder: 'rgba(20,24,31,.7)',
  /** The ring round what is under attack. */
  ring: '#ff503c',
  /** Without a signal: the ground of the noise and its lightest specks. */
  noise: '#17191d',
  speck: '#4c4f55',
} as const;
