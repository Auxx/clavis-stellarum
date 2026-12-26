import { placeBuilding } from '../../game/buildings/building';
import type { Command } from '../../game/commands';
import { tick } from '../../game/mission';
import { missionOn } from '../../game/testing/units';
import { VALUES } from '../../game/values';
import { type Point, worldToScreen } from '../render/camera';
import type { FrameInput } from '../render/renderer';
import { Recoil } from '../render/recoil';
import { TurretAim } from '../render/turret-aim';
import { UnitMotion } from '../render/unit-motion';
import type { OrderSound } from '../sound/sound-list';
import { CameraInput } from './camera-input';
import { PlacementMode } from './placement-mode';

/** Open ground with ice at 18..19 x 11..12. */
const ROWS = Array.from({ length: 24 }, (_, y) => {
  const row = '.'.repeat(40).split('');
  if (y === 0) row[0] = 'B';
  if (y === 23) row[39] = 'R';
  if (y === 11 || y === 12) row[18] = row[19] = 'i';
  return row.join('');
});

describe('PlacementMode', () => {
  let frame: FrameInput;
  let sent: Command[];
  let mode: PlacementMode;
  /** The kinds of the orders that were given, for their sounds. */
  let heard: OrderSound[];

  beforeEach(() => {
    const state = missionOn(...ROWS);
    // A camp centre at 10..12 x 8..10 and a fuel plant at 14..15 x 8..9.
    placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: true });
    placeBuilding(state, 'fuelPlant', 'blue', 14, 8, { finished: true });
    // The middle of the screen is (16, 12), and it shows x from 6 to 26.
    const camera = { centre: { x: 16, y: 12 }, zoom: 20, viewport: { width: 400, height: 300 } };
    frame = {
      camera,
      state,
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set(),
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
    };
    sent = [];
    heard = [];
    mode = new PlacementMode(
      () => frame,
      (command) => sent.push(command),
      'blue',
      (kind) => heard.push(kind),
    );
  });

  const at = (place: Point) => worldToScreen(frame.camera, place);
  const move = (place: Point) => mode.follow(at(place));
  /** Moves the mouse there from elsewhere, and clicks. */
  const click = (place: Point) => {
    move({ x: place.x - 2, y: place.y });
    move(place);
    mode.handle({ type: 'tap', ...at(place), pointerType: 'mouse' });
  };
  const tiles = () => mode.footprint()?.tiles ?? [];
  const corner = () => {
    const [first] = tiles();
    return first && { x: first.x, y: first.y };
  };
  const refused = () => tiles().filter(({ allowed }) => !allowed);
  const construct = (x: number, y: number) => ({
    type: 'construct',
    faction: 'blue',
    buildingType: 'barracks',
    x,
    y,
  });

  it('shows nothing until a building is chosen', () => {
    expect(mode.active).toBe(false);
    expect(mode.status()).toBeUndefined();
    expect(mode.footprint()).toBeUndefined();
  });

  it('starts with the footprint in the middle of the screen', () => {
    expect(mode.start('barracks', false)).toBe(true);
    expect(mode.active).toBe(true);
    expect(mode.status()).toEqual({ type: 'barracks', byTouch: false, refusal: null });
    expect(corner()).toEqual({ x: 15, y: 11 });
    expect(tiles()).toHaveLength(4);
  });

  it('does not start a building that the mission does not offer (AC-TUT-001.2)', () => {
    frame.state.canMake.buildings = ['fuelPlant'];
    expect(mode.start('barracks', false)).toBe(false);
    expect(mode.start('fuelPlant', false)).toBe(true);
  });

  it('does not start a building that is not available', () => {
    expect(mode.start('gunTurret', false)).toBe(false);
    expect(mode.active).toBe(false);
  });

  it('follows the pointer, with the tile under it in the middle (AC-BLD-002.4)', () => {
    mode.start('barracks', false);
    move({ x: 14.2, y: 13.9 });
    expect(corner()).toEqual({ x: 13, y: 13 });
    move({ x: 14.6, y: 14.4 });
    expect(corner()).toEqual({ x: 14, y: 13 });
  });

  it('follows the pointer as the map moves under it', () => {
    mode.start('barracks', false);
    move({ x: 14, y: 14 });
    frame.camera = { ...frame.camera, centre: { x: 18, y: 12 } };
    expect(corner()).toEqual({ x: 15, y: 13 });
  });

  it('stays on the map', () => {
    mode.start('barracks', false);
    mode.follow({ x: -1000, y: 5000 });
    expect(corner()).toEqual({ x: 0, y: 22 });
  });

  it('shows allowed and blocked tiles (AC-BLD-002.4)', () => {
    mode.start('barracks', false);
    move({ x: 14, y: 14 });
    expect(refused()).toEqual([]);
    // Half on the fuel plant.
    move({ x: 14, y: 10 });
    // It covers 13..14 x 9..10, and the plant 14..15 x 8..9.
    expect(refused()).toEqual([{ x: 14, y: 9, allowed: false }]);
    expect(mode.status()?.refusal).toBe('occupied');
  });

  describe('the sound of confirming (AC-SND-001.1)', () => {
    const secondClick = (point: Point) =>
      mode.handle({ type: 'doubleTap', ...at(point), pointerType: 'mouse' });
    const free = { x: 14, y: 14 };
    const onPlant = { x: 14, y: 10 };

    it('is that of a move order for a place where it may stand', () => {
      mode.start('barracks', false);
      click(free);
      secondClick(free);
      expect(heard).toEqual(['move']);
    });

    it('is refused for a place where it may not, once for a double click', () => {
      mode.start('barracks', false);
      click(onPlant);
      secondClick(onPlant);
      expect(heard).toEqual(['refused']);
      // The next press is heard again.
      click(onPlant);
      expect(heard).toEqual(['refused', 'refused']);
    });

    it('is nothing for a click before the mouse has moved', () => {
      mode.start('barracks', false, { x: 0, y: 0 });
      mode.handle({ type: 'tap', x: 0, y: 0, pointerType: 'mouse' });
      expect(heard).toEqual([]);
    });

    it('is nothing when nothing is placed, or placing is cancelled', () => {
      mode.confirm();
      mode.start('barracks', false);
      mode.cancel();
      mode.confirm();
      expect(heard).toEqual([]);
    });

    it('is one for a whole line of walls', () => {
      const from = { x: 5.5, y: 14.5 };
      const to = { x: 8.5, y: 14.5 };
      mode.start('wall', false);
      move(to);
      mode.handle({ type: 'box', from: at(from), to: at(to) });
      mode.handle({ type: 'boxEnd', from: at(from), to: at(to) });
      expect(sent).toHaveLength(1);
      expect(heard).toEqual(['move']);
    });
  });

  describe('buildings that were confirmed (D-22.7, D-29.4)', () => {
    const place = (point: Point) => {
      mode.start('barracks', false);
      click(point);
    };
    const centreId = () => frame.state.buildings[0]?.id;
    const unfinished = () => frame.state.buildings.filter(({ finished }) => !finished);

    it('count for their camp centre from the moment they are confirmed, until the next tick', () => {
      expect(mode.pending()).toEqual([]);
      place({ x: 8, y: 9 });
      expect(sent).toEqual([construct(7, 8)]);
      expect(mode.pending()).toEqual([{ campId: centreId(), type: 'barracks' }]);
      tick(frame.state, sent);
      expect(mode.pending()).toEqual([]);
      expect(unfinished()).toHaveLength(1);
    });

    it('are free again if the command is dropped', () => {
      place({ x: 8, y: 9 });
      // Something else used up the substrate before the command ran.
      frame.state.resources.blue.substrate = 0;
      tick(frame.state, sent);
      expect(unfinished()).toEqual([]);
      expect(mode.pending()).toEqual([]);
    });

    it('are none when placing was cancelled', () => {
      mode.start('barracks', false);
      mode.cancel();
      expect(mode.pending()).toEqual([]);
    });

    it('are remembered for each camp centre', () => {
      const second = placeBuilding(frame.state, 'campCentre', 'blue', 22, 8, { finished: true });
      place({ x: 8, y: 9 });
      place({ x: 23, y: 13 });
      expect(mode.pending()).toEqual([
        { campId: centreId(), type: 'barracks' },
        { campId: second.id, type: 'barracks' },
      ]);
    });

    it('make the camp centre busy for another place that belongs to it (D-22.4)', () => {
      placeBuilding(frame.state, 'campCentre', 'blue', 22, 8, { finished: true });
      place({ x: 8, y: 9 });
      mode.start('barracks', false);
      move({ x: 8, y: 13 });
      expect(mode.status()?.refusal).toBe('busy');
      expect(refused()).toHaveLength(4);
      expect(mode.confirm()).toBe(false);
      expect(sent).toHaveLength(1);
      move({ x: 23, y: 13 });
      expect(mode.status()?.refusal).toBeNull();
    });
  });

  it('shows every tile as blocked while the camp centre is building, or it cannot be paid', () => {
    mode.start('barracks', false);
    move({ x: 14, y: 14 });
    frame.state.resources.blue.substrate = VALUES.buildings.barracks.substrate - 1;
    tick(frame.state);
    expect(mode.status()?.refusal).toBe('cost');
    expect(refused()).toHaveLength(4);
    frame.state.resources.blue.substrate = 1000;
    tick(frame.state, [
      { type: 'construct', faction: 'blue', buildingType: 'barracks', x: 7, y: 8 },
    ]);
    expect(mode.status()?.refusal).toBe('busy');
    expect(refused()).toHaveLength(4);
  });

  it('sends construct for a left click on an allowed place, and ends', () => {
    mode.start('barracks', false);
    click({ x: 14, y: 14 });
    expect(sent).toEqual([construct(13, 13)]);
    expect(mode.active).toBe(false);
    expect(mode.footprint()).toBeUndefined();
  });

  it('builds what is shown when the mouse slips during the click', () => {
    mode.start('barracks', false);
    move({ x: 10, y: 14 });
    // The button goes down at 14.4, and the mouse slips 9 pixels before it is let go.
    move({ x: 14.4, y: 14 });
    move({ x: 14.85, y: 14 });
    expect(corner()).toEqual({ x: 14, y: 13 });
    mode.handle({ type: 'tap', ...at({ x: 14.4, y: 14 }), pointerType: 'mouse' });
    expect(sent).toEqual([construct(14, 13)]);
  });

  it('starts under the mouse that chose it, where a second click builds nothing', () => {
    const chosen = at({ x: 14, y: 14 });
    mode.start('barracks', false, chosen);
    expect(corner()).toEqual({ x: 13, y: 13 });
    // The hand is never quite still.
    mode.follow({ x: chosen.x + 2, y: chosen.y });
    mode.handle({ type: 'tap', ...chosen, pointerType: 'mouse' });
    expect(sent).toEqual([]);
    expect(mode.active).toBe(true);
    click({ x: 14, y: 14 });
    expect(sent).toEqual([construct(13, 13)]);
  });

  it('stays on the ground once a finger takes over from the mouse', () => {
    mode.start('barracks', false);
    move({ x: 14, y: 14 });
    mode.touch();
    expect(mode.status()?.byTouch).toBe(true);
    frame.camera = { ...frame.camera, centre: { x: 20, y: 12 } };
    expect(corner()).toEqual({ x: 13, y: 13 });
  });

  it('takes the second click of a double click too', () => {
    mode.start('barracks', false);
    click({ x: 14, y: 10 });
    move({ x: 14, y: 14 });
    mode.handle({ type: 'doubleTap', ...at({ x: 14, y: 14 }), pointerType: 'mouse' });
    expect(sent).toEqual([construct(13, 13)]);
  });

  it('goes on placing after a click on a place that is not allowed', () => {
    mode.start('barracks', false);
    click({ x: 14, y: 10 });
    expect(sent).toEqual([]);
    expect(mode.active).toBe(true);
    expect(corner()).toEqual({ x: 13, y: 9 });
  });

  it('is cancelled by a right click, which sends nothing', () => {
    mode.start('barracks', false);
    mode.handle({ type: 'order', ...at({ x: 14, y: 14 }) });
    expect(mode.active).toBe(false);
    expect(sent).toEqual([]);
  });

  it('ignores boxes', () => {
    mode.start('barracks', false);
    const corners = { from: { x: 0, y: 0 }, to: { x: 90, y: 90 } };
    mode.handle({ type: 'box', ...corners });
    mode.handle({ type: 'boxEnd', ...corners });
    mode.handle({ type: 'boxCancel' });
    expect(mode.active).toBe(true);
    expect(sent).toEqual([]);
  });

  it('ends when the building is no longer available', () => {
    mode.start('barracks', false);
    mode.update();
    expect(mode.active).toBe(true);
    frame.state.buildings = frame.state.buildings.filter(({ type }) => type !== 'fuelPlant');
    tick(frame.state);
    mode.update();
    expect(mode.active).toBe(false);
  });

  it('does not build what has become unavailable before the next frame', () => {
    mode.start('barracks', false);
    move({ x: 14, y: 14 });
    mode.footprint();
    frame.state.buildings = frame.state.buildings.filter(({ type }) => type !== 'fuelPlant');
    click({ x: 14, y: 14 });
    expect(sent).toEqual([]);
  });

  it('asks the game again only when the place or the mission changes', () => {
    mode.start('barracks', false);
    const first = mode.footprint();
    expect(mode.footprint()).toBe(first);
    tick(frame.state);
    expect(mode.footprint()).not.toBe(first);
  });

  describe('the ground where the building can go (AC-BLD-002.13, D-22.9)', () => {
    const ground = () => (mode.footprint()?.ground ?? []).map(({ x, y }) => `${x},${y}`);

    it.each([false, true])(
      'shows from when it is chosen until it is cancelled, by touch: %s',
      (byTouch) => {
        mode.start('barracks', byTouch);
        expect(ground()).toContain('7,8');
        expect(ground()).not.toContain('14,8');
        expect(ground()).not.toContain('30,8');
        mode.cancel();
        expect(mode.footprint()).toBeUndefined();
      },
    );

    it('is gone once the building is placed', () => {
      mode.start('barracks', false);
      click({ x: 14, y: 14 });
      expect(mode.footprint()).toBeUndefined();
    });

    it('is found once a tick, also while the pointer moves', () => {
      mode.start('barracks', false);
      move({ x: 14, y: 14 });
      const first = mode.footprint()?.ground;
      move({ x: 9, y: 14 });
      expect(mode.footprint()?.ground).toBe(first);
      placeBuilding(frame.state, 'fuelPlant', 'blue', 7, 8, { finished: true });
      tick(frame.state);
      expect(ground()).not.toContain('7,8');
    });

    it('is that of the building that was chosen last', () => {
      mode.start('barracks', false);
      expect(ground()).not.toContain('18,11');
      mode.start('waterPump', false);
      expect(ground()).toEqual(['18,11', '19,11', '18,12', '19,12']);
    });

    it('leaves out a camp centre that is busy, also with a building confirmed while paused', () => {
      placeBuilding(frame.state, 'campCentre', 'blue', 26, 8, { finished: true });
      mode.start('barracks', false);
      expect(ground()).toEqual(expect.arrayContaining(['7,8', '30,8']));
      click({ x: 8, y: 9 });
      mode.start('barracks', false);
      expect(ground()).not.toContain('7,12');
      expect(ground()).toContain('30,8');
      tick(frame.state, sent);
      expect(ground()).not.toContain('7,12');
      expect(ground()).toContain('30,8');
    });

    it('stays when the building cannot be paid for', () => {
      frame.state.resources.blue.substrate = 0;
      mode.start('barracks', false);
      expect(mode.status()?.refusal).toBe('cost');
      expect(ground()).toContain('7,8');
    });
  });

  it('goes on ice only for a water pump', () => {
    mode.start('waterPump', false);
    move({ x: 14, y: 14 });
    expect(mode.status()?.refusal).toBe('terrain');
    move({ x: 19, y: 12 });
    expect(mode.status()?.refusal).toBeNull();
  });

  describe('by touch', () => {
    const grab = (place: Point) => mode.handle({ type: 'grab', ...at(place) });
    const drag = (place: Point) => mode.handle({ type: 'drag', ...at(place) });
    const grabs = (place: Point) => mode.grabs(at(place));

    beforeEach(() => mode.start('barracks', true));

    it('has the footprint in the middle of the screen (AC-BLD-002.4)', () => {
      expect(mode.status()).toMatchObject({ byTouch: true });
      expect(corner()).toEqual({ x: 15, y: 11 });
    });

    it('can be taken where it is drawn, and not elsewhere', () => {
      expect(grabs({ x: 15.1, y: 11.1 })).toBe(true);
      expect(grabs({ x: 16.9, y: 12.9 })).toBe(true);
      expect(grabs({ x: 19, y: 12 })).toBe(false);
      mode.cancel();
      expect(grabs({ x: 16, y: 12 })).toBe(false);
    });

    it('can be taken within 22 pixels of the middle, however small it is', () => {
      // A tile is 5 pixels, so a turret is far smaller than a finger.
      frame.camera = { ...frame.camera, zoom: 5 };
      mode.cancel();
      placeBuilding(frame.state, 'barracks', 'blue', 7, 8, { finished: true });
      mode.start('gunTurret', true);
      const tile = corner();
      if (!tile) throw new Error('no footprint');
      const middle = { x: tile.x + 0.5, y: tile.y + 0.5 };
      expect(mode.grabs({ x: at(middle).x + 21, y: at(middle).y })).toBe(true);
      expect(mode.grabs({ x: at(middle).x + 23, y: at(middle).y })).toBe(false);
    });

    it('moves with the finger, keeping where it was taken (AC-BLD-002.4)', () => {
      // Its upper left part, a tile and a bit from the corner (15, 11).
      grab({ x: 15.2, y: 11.3 });
      expect(corner()).toEqual({ x: 15, y: 11 });
      drag({ x: 12.2, y: 14.3 });
      expect(corner()).toEqual({ x: 12, y: 14 });
      mode.handle({ type: 'drop' });
      expect(corner()).toEqual({ x: 12, y: 14 });
    });

    it('stays on the map while it is dragged', () => {
      grab({ x: 16, y: 12 });
      drag({ x: -50, y: 80 });
      expect(corner()).toEqual({ x: 0, y: 22 });
    });

    it('stays on the same ground when the map is moved', () => {
      frame.camera = { ...frame.camera, centre: { x: 20, y: 14 } };
      expect(corner()).toEqual({ x: 15, y: 11 });
    });

    it('does not move by a drag that started before it', () => {
      mode.cancel();
      mode.start('barracks', true);
      drag({ x: 8, y: 18 });
      expect(corner()).toEqual({ x: 15, y: 11 });
    });

    it('is not moved or built by a tap', () => {
      mode.handle({ type: 'tap', ...at({ x: 8, y: 18 }), pointerType: 'touch' });
      mode.handle({ type: 'doubleTap', ...at({ x: 8, y: 18 }), pointerType: 'pen' });
      expect(corner()).toEqual({ x: 15, y: 11 });
      expect(sent).toEqual([]);
    });

    it('is built by confirming, and dropped by cancelling (AC-BLD-002.4)', () => {
      expect(mode.confirm()).toBe(true);
      expect(sent).toEqual([construct(15, 11)]);
      expect(mode.active).toBe(false);
      mode.start('barracks', true);
      mode.cancel();
      expect(sent).toHaveLength(1);
      expect(mode.footprint()).toBeUndefined();
    });

    it('cannot be confirmed where it may not stand', () => {
      grab({ x: 16, y: 12 });
      drag({ x: 15, y: 9 });
      expect(mode.confirm()).toBe(false);
      expect(mode.active).toBe(true);
      expect(sent).toEqual([]);
    });

    it('stays where it is when a mouse takes over, until the mouse moves it', () => {
      move({ x: 14, y: 14 });
      expect(mode.status()?.byTouch).toBe(false);
      grab({ x: 14, y: 14 });
      expect(mode.status()?.byTouch).toBe(true);
      expect(corner()).toEqual({ x: 13, y: 13 });
    });
  });

  describe('walls (AC-BLD-006.2)', () => {
    const grab = (place: Point) => mode.handle({ type: 'grab', ...at(place) });
    const drag = (place: Point) => mode.handle({ type: 'drag', ...at(place) });
    const drop = () => mode.handle({ type: 'drop' });
    const tap = (place: Point) => mode.handle({ type: 'tap', ...at(place), pointerType: 'touch' });
    const grabs = (place: Point) => mode.grabs(at(place));
    const shown = () => tiles().map(({ x, y }) => `${x},${y}`);
    const line = (from: Point, to: Point) => ({
      type: 'constructWalls',
      faction: 'blue',
      from,
      to,
    });
    const cost = VALUES.buildings.wall.substrate;

    describe('by touch', () => {
      beforeEach(() => {
        mode.start('wall', true);
        tap({ x: 5.5, y: 14.5 });
      });

      it('start as one wall in the middle of the screen, which a tap moves', () => {
        mode.start('wall', true);
        expect(shown()).toEqual(['16,12']);
        tap({ x: 5.2, y: 14.9 });
        expect(shown()).toEqual(['5,14']);
        mode.handle({ type: 'doubleTap', ...at({ x: 7.5, y: 14.5 }), pointerType: 'touch' });
        expect(shown()).toEqual(['7,14']);
        expect(sent).toEqual([]);
      });

      it('go from the wall to the tile under the finger, in either direction', () => {
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 8.1, y: 14.9 });
        expect(shown()).toEqual(['5,14', '6,14', '7,14', '8,14']);
        drag({ x: 5.5, y: 12.5 });
        expect(shown()).toEqual(['5,14', '5,13', '5,12']);
        drop();
        expect(shown()).toEqual(['5,14', '5,13', '5,12']);
      });

      it('follow the longer of the two directions, and across if they are equal', () => {
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 7.5, y: 17.5 });
        expect(shown()).toEqual(['5,14', '5,15', '5,16', '5,17']);
        drag({ x: 7.5, y: 16.5 });
        expect(shown()).toEqual(['5,14', '6,14', '7,14']);
      });

      it('are at most 10, and stay on the map', () => {
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 30, y: 14.5 });
        expect(shown()).toHaveLength(VALUES.construction.maxWallLine);
        expect(shown().at(-1)).toBe('14,14');
        drag({ x: -30, y: 14.5 });
        expect(shown().at(-1)).toBe('0,14');
        drag({ x: 5.5, y: 100 });
        expect(shown().at(-1)).toBe('5,23');
      });

      it('stay one wall while the finger only trembles, even across the edge of the tile', () => {
        grab({ x: 5.9, y: 14.5 });
        drag({ x: 6.3, y: 14.5 });
        expect(shown()).toEqual(['5,14']);
      });

      it('can be taken along the whole line and not elsewhere, where a drag moves the map', () => {
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 9.5, y: 14.5 });
        drop();
        expect(grabs({ x: 5.5, y: 14.5 })).toBe(true);
        expect(grabs({ x: 9.5, y: 14.5 })).toBe(true);
        expect(grabs({ x: 12.5, y: 14.5 })).toBe(false);
        expect(grabs({ x: 7.5, y: 16.5 })).toBe(false);
      });

      it('can be taken within 22 pixels of the middle of each wall, also beyond the ends', () => {
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 9.5, y: 14.5 });
        drop();
        const end = at({ x: 9.5, y: 14.5 });
        expect(mode.grabs({ x: end.x + 21, y: end.y })).toBe(true);
        expect(mode.grabs({ x: end.x + 23, y: end.y })).toBe(false);
      });

      it('move to the next tile by a tap there, though it is near enough to take the wall', () => {
        expect(grabs({ x: 6.4, y: 14.5 })).toBe(true);
        grab({ x: 6.4, y: 14.5 });
        drop();
        expect(shown()).toEqual(['6,14']);
        // A tap on the line itself leaves it as it is.
        grab({ x: 6.5, y: 14.5 });
        drag({ x: 8.5, y: 14.5 });
        drop();
        grab({ x: 7.5, y: 14.5 });
        drop();
        expect(shown()).toEqual(['6,14', '7,14', '8,14']);
      });

      it('do not move when a second finger joins one beside the wall', () => {
        grab({ x: 6.4, y: 14.5 });
        mode.touch();
        drop();
        expect(shown()).toEqual(['5,14']);
      });

      it('change at the end that is nearer to the finger that takes the line', () => {
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 9.5, y: 14.5 });
        drop();
        grab({ x: 9.5, y: 14.5 });
        drag({ x: 7.5, y: 14.5 });
        drop();
        expect(shown()).toEqual(['5,14', '6,14', '7,14']);
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 3.5, y: 14.5 });
        expect(shown()).toEqual(['7,14', '6,14', '5,14', '4,14', '3,14']);
      });

      it('stay on their ground when the map moves, as when a second finger joins to zoom', () => {
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 7.5, y: 14.5 });
        drop();
        mode.touch();
        frame.camera = { ...frame.camera, centre: { x: 20, y: 14 }, zoom: 30 };
        expect(shown()).toEqual(['5,14', '6,14', '7,14']);
      });

      it('show which tiles are left out, and count and price the others', () => {
        tap({ x: 13.5, y: 8.5 });
        grab({ x: 13.5, y: 8.5 });
        drag({ x: 17.5, y: 8.5 });
        // The fuel plant covers 14 and 15.
        expect(refused().map(({ x }) => x)).toEqual([14, 15]);
        expect(tiles()).toHaveLength(5);
        expect(mode.footprint()?.leavesOut).toBe(true);
        expect(mode.status()).toEqual({
          type: 'wall',
          byTouch: true,
          refusal: null,
          walls: 3,
          substrate: 3 * cost,
        });
        expect(mode.confirm()).toBe(true);
        expect(sent).toEqual([line({ x: 13, y: 8 }, { x: 17, y: 8 })]);
        tick(frame.state, sent);
        expect(frame.state.buildings.filter(({ type }) => type === 'wall')).toHaveLength(3);
      });

      it('are all shown as blocked when the line as a whole is refused', () => {
        frame.state.resources.blue.substrate = 2 * cost;
        grab({ x: 5.5, y: 14.5 });
        drag({ x: 7.5, y: 14.5 });
        expect(mode.status()).toMatchObject({ refusal: 'cost', walls: 3, substrate: 3 * cost });
        expect(refused()).toHaveLength(3);
        expect(mode.footprint()?.leavesOut).toBe(false);
        expect(mode.confirm()).toBe(false);
        drag({ x: 6.5, y: 14.5 });
        expect(mode.status()?.refusal).toBeNull();
      });

      it('are one wall if confirmed without a drag, and placing ends (D-22.8)', () => {
        expect(mode.confirm()).toBe(true);
        expect(sent).toEqual([line({ x: 5, y: 14 }, { x: 5, y: 14 })]);
        expect(mode.active).toBe(false);
        expect(mode.pending()).toMatchObject([{ type: 'wall', walls: 1 }]);
      });

      it('make the camp centre busy from the moment they are confirmed (D-22.7)', () => {
        mode.confirm();
        mode.start('wall', true);
        tap({ x: 5.5, y: 16.5 });
        expect(mode.status()?.refusal).toBe('busy');
        expect(mode.confirm()).toBe(false);
        expect(sent).toHaveLength(1);
      });
    });

    describe('by mouse', () => {
      const box = (from: Point, to: Point) => {
        move(to);
        mode.handle({ type: 'box', from: at(from), to: at(to) });
      };
      const release = (from: Point, to: Point) =>
        mode.handle({ type: 'boxEnd', from: at(from), to: at(to) });
      const from = { x: 5.5, y: 14.5 };
      const to = { x: 8.5, y: 14.5 };

      beforeEach(() => {
        mode.start('wall', false);
        move(from);
      });

      it('are one wall that follows the pointer, and a click places it', () => {
        expect(shown()).toEqual(['5,14']);
        click(from);
        expect(sent).toEqual([line({ x: 5, y: 14 }, { x: 5, y: 14 })]);
        expect(mode.active).toBe(false);
      });

      it('are drawn with the button held, and placed when it is let go', () => {
        box(from, to);
        expect(shown()).toEqual(['5,14', '6,14', '7,14', '8,14']);
        expect(mode.status()).toMatchObject({ byTouch: false, walls: 4, substrate: 4 * cost });
        expect(sent).toEqual([]);
        release(from, to);
        expect(sent).toEqual([line({ x: 5, y: 14 }, { x: 8, y: 14 })]);
        expect(mode.active).toBe(false);
      });

      it('start on the same ground when the map moves meanwhile', () => {
        box(from, to);
        frame.camera = { ...frame.camera, centre: { x: 17, y: 12 } };
        expect(shown()[0]).toBe('5,14');
        expect(shown().at(-1)).toBe('9,14');
      });

      it('start on the same ground when the pointer passes its start after the map moved', () => {
        box(from, to);
        const pressed = at(from);
        frame.camera = { ...frame.camera, centre: { x: 18, y: 12 } };
        const point = (x: number) => ({ x: pressed.x + x, y: pressed.y });
        mode.handle({ type: 'box', from: pressed, to: point(2) });
        mode.handle({ type: 'box', from: pressed, to: point(60) });
        expect(shown()[0]).toBe('5,14');
        mode.handle({ type: 'boxEnd', from: pressed, to: point(60) });
        expect(sent).toEqual([line({ x: 5, y: 14 }, { x: 10, y: 14 })]);
      });

      it('start anew with the next press', () => {
        box(from, to);
        mode.handle({ type: 'boxCancel' });
        box({ x: 5.5, y: 16.5 }, { x: 7.5, y: 16.5 });
        expect(shown()).toEqual(['5,16', '6,16', '7,16']);
      });

      it('are not placed when the pointer returns to where it started', () => {
        box(from, to);
        box(from, { x: 5.7, y: 14.5 });
        expect(shown()).toEqual(['5,14']);
        mode.handle({ type: 'boxCancel' });
        expect(sent).toEqual([]);
        move({ x: 7.5, y: 14.5 });
        expect(shown()).toEqual(['7,14']);
      });

      it('go on as one wall after a line that is refused', () => {
        const onPlant = { x: 14.5, y: 8.5 };
        const alsoOnPlant = { x: 15.5, y: 8.5 };
        box(onPlant, alsoOnPlant);
        expect(mode.status()).toMatchObject({ refusal: 'occupied', walls: 0 });
        release(onPlant, alsoOnPlant);
        expect(sent).toEqual([]);
        expect(mode.active).toBe(true);
        expect(shown()).toEqual(['15,8']);
      });

      it('stay on the ground when a finger takes over, until the mouse moves again', () => {
        box(from, to);
        mode.touch();
        mode.handle({ type: 'boxCancel' });
        expect(shown()).toHaveLength(4);
        expect(mode.status()?.byTouch).toBe(true);
        move({ x: 7.5, y: 14.5 });
        expect(shown()).toEqual(['7,14']);
      });
    });

    describe('with real pointers', () => {
      let element: HTMLElement;
      let input: CameraInput;

      beforeEach(() => {
        element = document.createElement('div');
        element.setPointerCapture = () => undefined;
        input = new CameraInput(
          element,
          frame.state.map,
          (change) => (frame.camera = change(frame.camera)),
          (intent) => mode.handle(intent),
          mode,
        );
      });

      afterEach(() => input.disconnect());

      const point = (type: string, place: Point, init: PointerEventInit = {}) => {
        const { x, y } = at(place);
        const button = type === 'pointermove' ? -1 : 0;
        const all = { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, button, ...init };
        element.dispatchEvent(new PointerEvent(type, all));
      };
      const mouse = { pointerType: 'mouse' };

      it('are drawn and placed by a mouse, and the map stays', () => {
        const before = frame.camera;
        mode.start('wall', false);
        point('pointermove', { x: 9.5, y: 14.5 }, mouse);
        point('pointerdown', { x: 9.5, y: 14.5 }, mouse);
        point('pointermove', { x: 11.5, y: 14.5 }, mouse);
        expect(shown()).toEqual(['9,14', '10,14', '11,14']);
        point('pointermove', { x: 12.5, y: 14.5 }, mouse);
        point('pointerup', { x: 12.5, y: 14.5 }, mouse);
        expect(sent).toEqual([line({ x: 9, y: 14 }, { x: 12, y: 14 })]);
        expect(frame.camera).toBe(before);
      });

      it('are drawn by a finger that starts on the wall, and one elsewhere moves the map', () => {
        const before = frame.camera;
        mode.start('wall', true);
        point('pointerdown', { x: 16.5, y: 12.5 });
        point('pointermove', { x: 16.5, y: 15.5 });
        point('pointerup', { x: 16.5, y: 15.5 });
        const drawn = ['16,12', '16,13', '16,14', '16,15'];
        expect(shown()).toEqual(drawn);
        expect(frame.camera).toBe(before);
        point('pointerdown', { x: 20.5, y: 12.5 });
        point('pointermove', { x: 19.5, y: 12.5 });
        point('pointerup', { x: 19.5, y: 12.5 });
        expect(frame.camera.centre.x).toBeGreaterThan(before.centre.x);
        expect(shown()).toEqual(drawn);
        expect(sent).toEqual([]);
      });

      it('stay as drawn when a second finger joins to zoom', () => {
        mode.start('wall', true);
        point('pointerdown', { x: 16.5, y: 12.5 });
        point('pointermove', { x: 18.5, y: 12.5 });
        const drawn = shown();
        expect(drawn).toHaveLength(3);
        point('pointerdown', { x: 20.5, y: 12.5 }, { pointerId: 2 });
        point('pointermove', { x: 24.5, y: 12.5 }, { pointerId: 2 });
        input.update(16);
        expect(frame.camera.zoom).toBeGreaterThan(20);
        point('pointerup', { x: 24.5, y: 12.5 }, { pointerId: 2 });
        point('pointermove', { x: 15.5, y: 10.5 });
        expect(shown()).toEqual(drawn);
      });
    });

    it('does not make a line of another building', () => {
      mode.start('barracks', false);
      const [from, to] = [at({ x: 5, y: 14 }), at({ x: 9, y: 14 })];
      move({ x: 9, y: 14 });
      mode.handle({ type: 'box', from, to });
      expect(tiles()).toHaveLength(4);
      expect(mode.status()).not.toHaveProperty('walls');
      mode.handle({ type: 'boxEnd', from, to });
      expect(sent).toEqual([]);
    });
  });
});
