import { onTestFinished } from 'vitest';
import { type Building, placeBuilding } from '../../game/buildings/building';
import type { Command } from '../../game/commands';
import type { Faction } from '../../game/faction';
import { tileIndex, TileKind } from '../../game/map/map-data';
import { tick } from '../../game/mission';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { createUnit, type Unit } from '../../game/units/unit';
import type { UnitType } from '../../game/values';
import { canSee, look, rememberBuildings } from '../../game/vision';
import { type Point, worldToScreen } from '../render/camera';
import type { FrameInput } from '../render/renderer';
import { Recoil } from '../render/recoil';
import { TurretAim } from '../render/turret-aim';
import { UnitMotion } from '../render/unit-motion';
import type { OrderSound } from '../sound/sound-list';
import { MissionInput } from './mission-input';

describe('MissionInput', () => {
  let frame: FrameInput | undefined;
  let sent: Command[];
  let input: MissionInput;
  let tank: Unit;
  let otherTank: Unit;
  let squad: Unit;
  let enemy: Unit;
  /** The types of what the player selected, each time they did. */
  let answered: string[][];
  /** How often Escape found nothing left to end. */
  let asked: number;
  /** The kinds of the orders that were given, for their sounds. */
  let heard: OrderSound[];
  /** How often the M key was pressed. */
  let mapKeys: number;

  beforeEach(() => {
    mapKeys = 0;
    // Open ground, 64 by 64 tiles.
    const row = '.'.repeat(63);
    const state = missionOn(`B${row}`, ...Array<string>(62).fill(`.${row}`), `${row}R`);
    const add = (type: UnitType, faction: Faction, x: number, y: number) =>
      createUnit(state, type, faction, x, y);
    tank = add('mainTank', 'blue', 30, 30);
    otherTank = add('mainTank', 'blue', 34, 30);
    squad = add('rifleInfantry', 'blue', 30, 33);
    enemy = add('mainTank', 'red', 34, 33);
    // Shows x from 22 to 42 and y from 24.5 to 39.5.
    const camera = { centre: { x: 32, y: 32 }, zoom: 20, viewport: { width: 400, height: 300 } };
    sent = [];
    asked = 0;
    answered = [];
    heard = [];
    input = new MissionInput(
      () => frame,
      (command) => sent.push(command),
      'blue',
      () => asked++,
      (selected) => answered.push(selected.map(({ type }) => type)),
      (kind) => heard.push(kind),
      () => mapKeys++,
    );
    frame = {
      camera,
      state,
      alpha: 0,
      marks: input.marks.current,
      box: undefined,
      selected: input.selection.ids(),
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
    };
  });

  afterEach(() => input.disconnect());

  const at = (place: Point) => {
    if (!frame) throw new Error('no frame');
    return worldToScreen(frame.camera, place);
  };
  const tap = (place: Point, pointerType = 'touch') =>
    input.handle({ type: 'tap', ...at(place), pointerType });
  const doubleTap = (place: Point, pointerType = 'touch') =>
    input.handle({ type: 'doubleTap', ...at(place), pointerType });
  const rightClick = (place: Point) => input.handle({ type: 'order', ...at(place) });
  const selected = () => [...input.selection.ids()];
  const moveTo = (x: number, y: number, ...unitIds: number[]) => ({
    type: 'move',
    faction: 'blue',
    unitIds,
    x,
    y,
  });
  const ground = { x: 26, y: 36 };

  it.each(['touch', 'mouse', 'pen'])(
    "selects the player's unit by a tap with %s, and nothing else (AC-CTL-001.1)",
    (pointerType) => {
      tap(tank, pointerType);
      expect(selected()).toEqual([tank.id]);
      tap(squad, pointerType);
      expect(selected()).toEqual([squad.id]);
      expect(sent).toEqual([]);
    },
  );

  describe('tells what kind of order was given, for its sound (AC-SND-001.1)', () => {
    it('is one move for an order to 20 units', () => {
      if (!frame) throw new Error('no frame');
      const { state } = frame;
      const units = Array.from({ length: 20 }, (_, i) =>
        createUnit(state, 'rifleInfantry', 'blue', 24.5 + i / 2, 27.5),
      );
      input.selection.replace(units);
      rightClick(ground);
      expect(sent).toHaveLength(1);
      expect(heard).toEqual(['move']);
    });

    it('is one for an order that sends more than one command', () => {
      if (!frame) throw new Error('no frame');
      const { state } = frame;
      const index = tileIndex(state.map, 26, 36);
      state.map.tiles[index] = TileKind.Substrate;
      state.map.substrate[index] = 10;
      input.selection.replace([createUnit(state, 'harvester', 'blue', 28.5, 36.5), tank]);
      rightClick({ x: 26.5, y: 36.5 });
      expect(sent).toHaveLength(2);
      expect(heard).toEqual(['move']);
    });

    it('is attack for an order to attack, and move for Stop', () => {
      tap(tank);
      tap(enemy);
      input.stop();
      expect(heard).toEqual(['attack', 'move']);
    });

    it('is nothing where no order is given', () => {
      input.stop();
      rightClick(ground);
      tap(tank);
      rightClick({ x: -5, y: 30 });
      input.enqueue(1, 'mainTank');
      input.cancelConstruction(1);
      expect(heard).toEqual([]);
    });
  });

  it('selects instead of ordering when another of the units is tapped (AC-CTL-002.2)', () => {
    tap(tank);
    tap(otherTank);
    expect(selected()).toEqual([otherTank.id]);
    expect(sent).toEqual([]);
    expect(input.marks.current).toEqual([]);
  });

  it('orders the selected units by a tap on the ground by touch (AC-CTL-002.1)', () => {
    tap(tank);
    tap(ground);
    expect(sent).toEqual([moveTo(26, 36, tank.id)]);
    expect(selected()).toEqual([tank.id]);
  });

  it('orders by a right click, also on one of the units, but not by a left one (AC-CTL-002.1)', () => {
    tap(tank, 'mouse');
    tap(ground, 'mouse');
    doubleTap(ground, 'mouse');
    expect(sent).toEqual([]);
    tap(tank, 'mouse');
    rightClick(ground);
    rightClick(squad);
    expect(sent).toEqual([moveTo(26, 36, tank.id), moveTo(30, 33, tank.id)]);
    expect(selected()).toEqual([tank.id]);
  });

  describe('tells what the player selects, for its sound (AC-SND-001.2)', () => {
    const box = (from: Point, to: Point) =>
      input.handle({ type: 'boxEnd', from: at(from), to: at(to) });

    it('once for each tap or box, however many units are in it', () => {
      tap(tank);
      box({ x: 29, y: 29 }, { x: 35, y: 34 });
      expect(answered).toEqual([['mainTank'], ['mainTank', 'mainTank', 'rifleInfantry']]);
    });

    it('again for the same units, but not for a second tap that adds none', () => {
      tap(squad);
      tap(squad);
      expect(answered).toHaveLength(2);
      doubleTap(squad);
      expect(answered).toHaveLength(2);
      tap(tank);
      doubleTap(tank);
      expect(answered.slice(2)).toEqual([['mainTank'], ['mainTank', 'mainTank']]);
    });

    it('not for an order, an empty box, clearing, or units that are lost', () => {
      tap(tank);
      answered = [];
      tap(ground);
      box({ x: 23, y: 25 }, { x: 24, y: 26 });
      if (frame) frame.state.units = frame.state.units.filter((unit) => unit !== tank);
      input.update(16);
      input.clearSelection();
      expect(selected()).toEqual([]);
      expect(answered).toEqual([]);
    });
  });

  it('does nothing on the ground with nothing selected', () => {
    tap(ground);
    doubleTap(ground);
    rightClick(ground);
    input.stop();
    expect(sent).toEqual([]);
    expect(input.marks.current).toEqual([]);
    expect(selected()).toEqual([]);
  });

  it('gives no order outside the map', () => {
    tap(tank);
    tap({ x: -1, y: 30 });
    rightClick({ x: 30, y: 64.5 });
    expect(sent).toEqual([]);
    expect(input.marks.current).toEqual([]);
  });

  it("selects the player's units in a box, and keeps the selection if there are none (AC-CTL-001.2)", () => {
    const box = (from: Point, to: Point) =>
      input.handle({ type: 'boxEnd', from: at(from), to: at(to) });
    box({ x: 35, y: 34 }, { x: 29, y: 29 });
    expect(selected()).toEqual([tank.id, otherTank.id, squad.id]);
    box({ x: 29, y: 32 }, { x: 35, y: 34 });
    expect(selected()).toEqual([squad.id]);
    box({ x: 24, y: 34 }, { x: 28, y: 38 });
    expect(selected()).toEqual([squad.id]);
  });

  it('has a box to draw until it is finished or cancelled', () => {
    const corners = { from: { x: 10, y: 10 }, to: { x: 50, y: 40 } };
    expect(input.box).toBeUndefined();
    input.handle({ type: 'box', ...corners });
    expect(input.box).toMatchObject(corners);
    input.handle({ type: 'boxCancel' });
    expect(input.box).toBeUndefined();
    input.handle({ type: 'box', ...corners });
    input.handle({ type: 'boxEnd', ...corners });
    expect(input.box).toBeUndefined();
  });

  it('selects all units of the type by a double tap (AC-CTL-001.5)', () => {
    tap(tank);
    doubleTap(tank);
    expect(selected()).toEqual([tank.id, otherTank.id]);
    expect(sent).toEqual([]);
  });

  it.each(['touch', 'mouse'])(
    'selects the type by a double tap with %s on a unit that drives on in between (AC-CTL-001.5)',
    (pointerType) => {
      const place = { x: tank.x, y: tank.y };
      tap(place, pointerType);
      Object.assign(tank, { x: 28, prevX: 28 });
      doubleTap(place, pointerType);
      expect(selected()).toEqual([tank.id, otherTank.id]);
      expect(sent).toEqual([]);
    },
  );

  it('forgets the unit of an earlier tap once the ground is tapped', () => {
    tap(tank);
    tap(ground);
    doubleTap(ground);
    expect(selected()).toEqual([tank.id]);
    expect(sent).toHaveLength(2);
  });

  it('counts a double tap that is not on a unit as a tap, so quick orders are not lost', () => {
    tap(tank);
    tap(ground);
    doubleTap({ x: 27, y: 36 });
    expect(sent).toEqual([moveTo(26, 36, tank.id), moveTo(27, 36, tank.id)]);
  });

  it('finds a unit where it is drawn, between two ticks', () => {
    if (!frame) throw new Error('no frame');
    Object.assign(tank, { prevX: 26, prevY: 30 });
    frame.alpha = 0.25;
    tap({ x: 27, y: 30 });
    expect(selected()).toEqual([tank.id]);
    input.clearSelection();
    tap({ x: 30, y: 30 });
    expect(selected()).toEqual([]);
  });

  it('never selects an enemy, also when it is closer than a unit (D-13.8)', () => {
    tap(enemy);
    expect(selected()).toEqual([]);
    Object.assign(enemy, { x: 31, prevX: 31, y: 30, prevY: 30 });
    tap({ x: 30.7, y: 30 });
    expect(selected()).toEqual([]);
  });

  it('marks the target of an order at once (AC-CTL-002.3, 002.4)', () => {
    tap(tank);
    expect(input.marks.current).toEqual([]);
    tap(ground);
    expect(input.marks.current).toEqual([{ kind: 'move', ...ground, ageMs: 0 }]);
    input.update(16);
    input.update(500);
    expect(input.marks.current).toEqual([]);
  });

  it('never selects an animal, but attacks it with the selected units (AC-WLD-001.2)', () => {
    if (!frame) throw new Error('no frame');
    const nipper = createUnit(frame.state, 'nipper', 'wildlife', 26, 28);
    look(frame.state);
    tap(nipper);
    expect(selected()).toEqual([]);
    input.handle({ type: 'boxEnd', from: at({ x: 25, y: 27 }), to: at({ x: 27, y: 29 }) });
    expect(selected()).toEqual([]);
    tap(tank);
    tap(nipper);
    expect(sent).toEqual([
      { type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: nipper.id },
    ]);
  });

  it('attacks a calm slab only on an order of the player (AC-WLD-003.2)', () => {
    if (!frame) throw new Error('no frame');
    const slab = createUnit(frame.state, 'slab', 'wildlife', 26, 28);
    look(frame.state);
    tap(slab);
    expect(selected()).toEqual([]);
    expect(sent).toEqual([]);
    tap(tank);
    tap(slab);
    expect(sent).toEqual([
      { type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: slab.id },
    ]);
  });

  describe('at an enemy unit (REQ-CTL-002)', () => {
    const attack = () => ({
      type: 'attack',
      faction: 'blue',
      unitIds: [tank.id],
      targetId: enemy.id,
    });

    it.each([
      ['a tap', () => tap(enemy)],
      ['a right click', () => rightClick(enemy)],
    ])('orders an attack by %s, with the attack mark (AC-CTL-002.1, 002.3)', (_, order) => {
      tap(tank);
      order();
      expect(sent).toEqual([attack()]);
      expect(input.marks.current).toEqual([{ kind: 'attack', x: 34, y: 33, ageMs: 0 }]);
      expect(selected()).toEqual([tank.id]);
    });

    it('takes the enemy when it is closer than a unit of the player, and not else', () => {
      tap(tank);
      Object.assign(enemy, { x: 31, prevX: 31, y: 30, prevY: 30 });
      tap({ x: 30.7, y: 30 });
      expect(sent).toEqual([attack()]);
      rightClick({ x: 30.2, y: 30 });
      expect(sent.at(-1)).toMatchObject({ type: 'move' });
    });

    it('attacks the enemy within reach of the tap, and marks where it is drawn', () => {
      tap(tank);
      Object.assign(enemy, { prevX: 36 });
      if (!frame) throw new Error('no frame');
      frame.alpha = 0.5;
      tap({ x: 35.8, y: 33 });
      expect(sent).toEqual([attack()]);
      expect(input.marks.current).toMatchObject([{ x: 35, y: 33 }]);
    });

    it('moves to workers instead, and is heard as a move (AC-UNT-018.1)', () => {
      enemy.health = 0;
      if (!frame) throw new Error('no frame');
      createUnit(frame.state, 'workers', 'green', 34, 33);
      tap(tank);
      heard.length = 0;
      tap({ x: 34, y: 33 });
      expect(sent).toEqual([moveTo(34, 33, tank.id)]);
      expect(input.marks.current).toMatchObject([{ kind: 'move', x: 34, y: 33 }]);
      expect(heard).toEqual(['move']);
    });

    it('refuses an attack on a unit or building that gave up, without a mark (AC-WAR-011.6)', () => {
      if (!frame) throw new Error('no frame');
      const barracks = placeBuilding(frame.state, 'barracks', 'red', 38, 32, { finished: true });
      rememberBuildings(frame.state);
      frame.state.gaveUp.push('red');
      tap(tank);
      heard.length = 0;
      tap(enemy);
      tap({ x: 39, y: 33 });
      const attack = { type: 'attack', faction: 'blue', unitIds: [tank.id] };
      // Sent all the same, because the mission is what tells the player why not.
      expect(sent).toEqual([
        { ...attack, targetId: enemy.id },
        { ...attack, targetId: barracks.id },
      ]);
      expect(input.marks.current).toEqual([]);
      expect(heard).toEqual(['refused', 'refused']);
    });

    it('lets go of workers who go over to Shinsei (AC-UNT-018.2)', () => {
      if (!frame) throw new Error('no frame');
      const workers: Unit = createUnit(frame.state, 'workers', 'blue', 26, 33);
      tap(workers);
      input.update(16);
      expect(selected()).toEqual([workers.id]);
      workers.faction = 'green';
      input.update(16);
      expect(selected()).toEqual([]);
    });

    it('moves there when the enemy is destroyed', () => {
      tap(tank);
      enemy.health = 0;
      tap(enemy);
      expect(sent).toEqual([moveTo(34, 33, tank.id)]);
    });
  });

  describe('at an enemy building (REQ-CTL-002)', () => {
    const enemyBuilding = () => {
      if (!frame) throw new Error('no frame');
      const factory = placeBuilding(frame.state, 'vehicleFactory', 'red', 25, 27, {
        finished: true,
      });
      rememberBuildings(frame.state);
      return factory;
    };

    it.each([
      ['a tap', (place: Point) => tap(place)],
      ['a right click', (place: Point) => rightClick(place)],
    ])('orders an attack by %s, with the attack mark (AC-CTL-002.1)', (_, order) => {
      const factory = enemyBuilding();
      tap(tank);
      order({ x: 26, y: 28 });
      expect(sent).toEqual([
        { type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: factory.id },
      ]);
      // At the middle of the building.
      expect(input.marks.current).toEqual([{ kind: 'attack', x: 26.5, y: 28.5, ageMs: 0 }]);
      expect(selected()).toEqual([tank.id]);
    });

    it('moves to the ground beside it, and does not attack a building of the player', () => {
      enemyBuilding();
      if (!frame) throw new Error('no frame');
      placeBuilding(frame.state, 'barracks', 'blue', 36, 27, { finished: true });
      tap(tank);
      rightClick({ x: 24, y: 28 });
      expect(sent).toEqual([moveTo(24, 28, tank.id)]);
      rightClick({ x: 36.5, y: 27.5 });
      expect(sent.at(-1)).toMatchObject({ type: 'move' });
    });

    it('takes a unit of the enemy over the building it stands in front of', () => {
      enemyBuilding();
      Object.assign(enemy, { x: 26, prevX: 26, y: 28, prevY: 28 });
      tap(tank);
      rightClick({ x: 26, y: 28 });
      expect(sent).toEqual([
        { type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: enemy.id },
      ]);
    });
  });

  describe('at an enemy building with a repair bot (AC-UNT-010.1)', () => {
    const add = (type: 'barracks' | 'campCentre', finished = true) => {
      if (!frame) throw new Error('no frame');
      const building = placeBuilding(frame.state, type, 'red', 25, 27, { finished });
      const bot = createUnit(frame.state, 'repairBot', 'blue', 26, 34);
      rememberBuildings(frame.state);
      input.selection.replace([bot]);
      return { building, bot };
    };

    it.each([
      ['a tap', (place: Point) => tap(place)],
      ['a right click', (place: Point) => rightClick(place)],
    ])('hijacks it by %s, with a mark of its own', (_, order) => {
      const { building, bot } = add('barracks');
      order({ x: 26, y: 28 });
      expect(sent).toEqual([
        { type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: building.id },
      ]);
      expect(input.marks.current).toEqual([{ kind: 'hijack', x: 26, y: 28, ageMs: 0 }]);
    });

    it('leaves no mark when the mission has the player spare it, and the group stays (AC-ENC-004.4)', () => {
      const { building, bot } = add('barracks');
      if (frame) frame.state.spared = ['barracks'];
      input.selection.replace([bot, tank]);
      rightClick({ x: 26, y: 28 });
      expect(sent).toEqual([
        { type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: building.id },
      ]);
      expect(input.marks.current).toEqual([]);
      // The warning that the mission then shows plays nothing of its own.
      expect(heard).toEqual(['refused']);
    });

    it.each([
      ['a camp centre', 'campCentre', true],
      ['one that was rising when it was last seen', 'barracks', false],
    ] as const)('only goes to %s', (_, type, finished) => {
      const { bot } = add(type, finished);
      tap({ x: 26, y: 28 });
      expect(sent).toMatchObject([{ type: 'move', unitIds: [bot.id] }]);
    });
  });

  describe('with a harvester (REQ-CTL-002, AC-CTL-002.1)', () => {
    let harvester: Unit;
    let refinery: Building;
    const field = { x: 26.5, y: 36.5 };

    beforeEach(() => {
      if (!frame) throw new Error('no frame');
      const { state } = frame;
      const index = tileIndex(state.map, 26, 36);
      state.map.tiles[index] = TileKind.Substrate;
      state.map.substrate[index] = 10;
      harvester = createUnit(state, 'harvester', 'blue', 24, 30);
      refinery = placeBuilding(state, 'substrateRefinery', 'blue', 37, 29, { finished: true });
    });
    const gather = () => ({
      type: 'gather',
      faction: 'blue',
      unitIds: [harvester.id],
      x: expect.closeTo(field.x) as number,
      y: expect.closeTo(field.y) as number,
    });
    const unload = () => ({
      type: 'unload',
      faction: 'blue',
      unitIds: [harvester.id],
      buildingId: refinery.id,
    });
    const middle = { x: 38.5, y: 30 };

    it('has it gather at a field by a tap or a right click, until the field is empty', () => {
      tap(harvester);
      tap(field);
      rightClick(field);
      expect(sent).toEqual([gather(), gather()]);
      expect(input.marks.current).toHaveLength(2);
      frame?.state.map.substrate.fill(0);
      tap(field);
      expect(sent[2]).toMatchObject({ type: 'move' });
    });

    it('has it unload at the refinery by a tap or a right click, instead of selecting that', () => {
      tap(harvester);
      tap(middle);
      rightClick(middle);
      expect(sent).toEqual([unload(), unload()]);
      expect(selected()).toEqual([harvester.id]);
    });

    it('has it unload by a tap just outside the edge of the refinery, which would select it too', () => {
      tap(harvester);
      tap({ x: 38.5, y: 28.8 });
      rightClick({ x: 38.5, y: 28.8 });
      expect(sent).toEqual([unload(), unload()]);
      expect(selected()).toEqual([harvester.id]);
    });

    it('selects the refinery with the left mouse button, or with no harvester selected', () => {
      tap(harvester, 'mouse');
      tap(middle, 'mouse');
      expect(selected()).toEqual([refinery.id]);
      tap(tank);
      tap(middle);
      expect(selected()).toEqual([refinery.id]);
      expect(sent).toEqual([]);
    });

    it('selects a refinery that is still rising, and a unit in front of a finished one', () => {
      if (!frame) throw new Error('no frame');
      const waiting = createUnit(frame.state, 'harvester', 'blue', 38.5, 31.5);
      tap(harvester);
      tap(waiting);
      expect(selected()).toEqual([waiting.id]);
      refinery.finished = false;
      tap(middle);
      expect(selected()).toEqual([refinery.id]);
      expect(sent).toEqual([]);
    });
  });

  describe('with a repair bot (REQ-CTL-002, AC-CTL-002.2, REQ-UNT-008)', () => {
    let bot: Unit;
    const middle = { x: 26, y: 28 };

    const place = (type: 'barracks' | 'substrateRefinery', finished = true) => {
      if (!frame) throw new Error('no frame');
      return placeBuilding(frame.state, type, 'blue', 25, 27, { finished });
    };
    const add = (type: UnitType, x: number, y: number) => {
      if (!frame) throw new Error('no frame');
      return createUnit(frame.state, type, 'blue', x, y);
    };
    const repair = (targetId: number, ...unitIds: number[]) => ({
      type: 'repair',
      faction: 'blue',
      unitIds,
      targetId,
    });
    const select = (...units: Unit[]) => input.selection.replace(units);

    beforeEach(() => {
      bot = add('repairBot', 26, 34);
    });

    it.each(['touch', 'pen'])(
      'repairs a damaged vehicle that is tapped with %s when only bots are selected',
      (pointerType) => {
        tank.health -= 10;
        select(bot);
        tap(tank, pointerType);
        expect(sent).toEqual([repair(tank.id, bot.id)]);
        expect(selected()).toEqual([bot.id]);
        expect(input.marks.current).toEqual([{ kind: 'move', x: 30, y: 30, ageMs: 0 }]);
      },
    );

    it('repairs a damaged building by a tap or a right click, marked at its middle', () => {
      const barracks = place('barracks');
      barracks.health -= 10;
      select(bot);
      tap({ x: 26, y: 28 });
      rightClick({ x: 26, y: 28 });
      expect(sent).toEqual([repair(barracks.id, bot.id), repair(barracks.id, bot.id)]);
      expect(selected()).toEqual([bot.id]);
      expect(input.marks.current).toMatchObject([middle, middle]);
    });

    it('selects a damaged vehicle or building by a left click, and repairs it by a right one', () => {
      const barracks = place('barracks');
      barracks.health -= 10;
      tank.health -= 10;
      select(bot);
      rightClick(tank);
      expect(sent).toEqual([repair(tank.id, bot.id)]);
      tap(tank, 'mouse');
      expect(selected()).toEqual([tank.id]);
      select(bot);
      tap(middle, 'mouse');
      expect(selected()).toEqual([barracks.id]);
      expect(sent).toHaveLength(1);
    });

    it.each(['touch', 'mouse'])(
      'selects a vehicle and a building at full health by %s',
      (pointerType) => {
        const barracks = place('barracks');
        select(bot);
        tap(tank, pointerType);
        expect(selected()).toEqual([tank.id]);
        select(bot);
        tap(middle, pointerType);
        expect(selected()).toEqual([barracks.id]);
        expect(sent).toEqual([]);
      },
    );

    it('selects infantry that is hurt, and a damaged building that is still rising', () => {
      const barracks = place('barracks', false);
      barracks.health -= 10;
      squad.health -= 10;
      select(bot);
      tap(squad);
      expect(selected()).toEqual([squad.id]);
      select(bot);
      tap(middle);
      expect(selected()).toEqual([barracks.id]);
      select(bot);
      rightClick(squad);
      expect(sent).toEqual([moveTo(30, 33, bot.id)]);
    });

    it('still attacks an enemy that is damaged', () => {
      enemy.health -= 10;
      select(bot);
      tap(enemy);
      expect(sent).toEqual([
        { type: 'attack', faction: 'blue', unitIds: [bot.id], targetId: enemy.id },
      ]);
    });

    it('moves to the exact point on a damaged vehicle when no bot is selected', () => {
      tank.health -= 10;
      select(otherTank);
      rightClick({ x: 30.2, y: 30 });
      expect(sent).toEqual([moveTo(30.2, 30, otherTank.id)]);
    });

    it('repairs a damaged bot with another bot, and selects the only selected bot', () => {
      const other = add('repairBot', 28, 36);
      other.health -= 10;
      select(bot);
      tap(other);
      expect(sent).toEqual([repair(other.id, bot.id)]);
      select(other);
      tap(other);
      expect(selected()).toEqual([other.id]);
      rightClick(other);
      expect(sent).toHaveLength(2);
      expect(sent[1]).toMatchObject({ type: 'move', unitIds: [other.id] });
    });

    it('selects with other units selected too, and repairs and moves by a right click', () => {
      tank.health -= 10;
      select(bot, otherTank);
      rightClick(tank);
      expect(sent).toEqual([repair(tank.id, bot.id), moveTo(30, 30, otherTank.id)]);
      tap(tank);
      expect(selected()).toEqual([tank.id]);
      expect(sent).toHaveLength(2);
    });

    it('gives one tap both orders at a damaged refinery, for bots and harvesters', () => {
      const refinery = place('substrateRefinery');
      refinery.health -= 10;
      const harvester = add('harvester', 24, 34);
      select(bot, harvester, otherTank);
      const at = { x: 26.5, y: 28 };
      tap(at);
      expect(sent).toEqual([
        repair(refinery.id, bot.id),
        { type: 'unload', faction: 'blue', unitIds: [harvester.id], buildingId: refinery.id },
        moveTo(26.5, 28, otherTank.id),
      ]);
      expect(selected()).toEqual([bot.id, harvester.id, otherTank.id]);
    });

    it('gives two orders, not all tanks, for two quick taps on a damaged tank', () => {
      tank.health -= 10;
      select(bot);
      tap(tank);
      doubleTap(tank);
      expect(sent).toEqual([repair(tank.id, bot.id), repair(tank.id, bot.id)]);
      expect(selected()).toEqual([bot.id]);
    });

    it('gives the second order to a target that drove on between the two taps', () => {
      tank.health -= 10;
      select(bot);
      const first = { x: 30, y: 30 };
      tap(first);
      Object.assign(tank, { x: 28.5, prevX: 28.5 });
      doubleTap(first);
      expect(sent).toEqual([repair(tank.id, bot.id), repair(tank.id, bot.id)]);
      expect(selected()).toEqual([bot.id]);
    });

    it('selects the type by a double tap whose first tap selected a damaged unit', () => {
      tank.health -= 10;
      select(otherTank);
      tap(tank);
      doubleTap(tank);
      expect(selected()).toEqual([tank.id, otherTank.id]);
      expect(sent).toEqual([]);
    });
  });

  describe('a click on an empty place (AC-CTL-001.6, D-13.11)', () => {
    const empty = (screen: Point) => input.handle({ type: 'tap', ...screen, pointerType: 'mouse' });
    const box = (from: Point, to: Point) =>
      input.handle({ type: 'boxEnd', from: at(from), to: at(to) });
    const tileAtPlace = (x: number, y: number, kind: TileKind, amount = 0) => {
      if (!frame) throw new Error('no frame');
      const index = tileIndex(frame.state.map, x, y);
      frame.state.map.tiles[index] = kind;
      frame.state.map.substrate[index] = amount;
    };

    it.each([
      ['ground', ground, () => undefined],
      ['rock', { x: 26.5, y: 36.5 }, () => tileAtPlace(26, 36, TileKind.Rock)],
      ['ice', { x: 26.5, y: 36.5 }, () => tileAtPlace(26, 36, TileKind.Ice)],
      [
        'a substrate field',
        { x: 26.5, y: 36.5 },
        () => tileAtPlace(26, 36, TileKind.Substrate, 10),
      ],
      ['outside the map', { x: -1, y: 30 }, () => undefined],
    ])('clears selected units on %s', (_name, place, prepare) => {
      prepare();
      tap(tank, 'mouse');
      tap(squad, 'mouse');
      tap(place, 'mouse');
      expect(selected()).toEqual([]);
      expect(sent).toEqual([]);
      expect(input.marks.current).toEqual([]);
    });

    it('clears a selected building', () => {
      if (!frame) throw new Error('no frame');
      const barracks = placeBuilding(frame.state, 'barracks', 'blue', 25, 27, { finished: true });
      tap({ x: 26, y: 28 }, 'mouse');
      expect(selected()).toEqual([barracks.id]);
      tap(ground, 'mouse');
      expect(selected()).toEqual([]);
    });

    it('keeps the selection on or near an enemy that is seen (D-13.8)', () => {
      tap(tank, 'mouse');
      tap(enemy, 'mouse');
      expect(selected()).toEqual([tank.id]);
      tap({ x: enemy.x + 0.6, y: enemy.y }, 'mouse');
      expect(selected()).toEqual([tank.id]);
    });

    it('keeps a selected building on or near an enemy', () => {
      if (!frame) throw new Error('no frame');
      const barracks = placeBuilding(frame.state, 'barracks', 'blue', 25, 27, { finished: true });
      placeBuilding(frame.state, 'barracks', 'red', 36, 27, { finished: true });
      rememberBuildings(frame.state);
      tap({ x: 26, y: 28 }, 'mouse');
      tap({ x: 37, y: 28 }, 'mouse');
      expect(selected()).toEqual([barracks.id]);
      // 4 pixels outside its edge.
      tap({ x: 35.8, y: 28 }, 'mouse');
      expect(selected()).toEqual([barracks.id]);
    });

    it('keeps the selection with a box around nothing', () => {
      tap(tank, 'mouse');
      box({ x: 24, y: 34 }, { x: 28, y: 38 });
      expect(selected()).toEqual([tank.id]);
    });

    it('forgets the unit of the last click, so a double click there does not select it', () => {
      tap(tank, 'mouse');
      tap(ground, 'mouse');
      doubleTap(ground, 'mouse');
      expect(selected()).toEqual([]);
    });

    it('ends the look at where a mobile camp would deploy', () => {
      if (!frame) throw new Error('no frame');
      const camp = createUnit(frame.state, 'mobileCamp', 'blue', 26.5, 29.5);
      tap(camp, 'mouse');
      input.startDeploy();
      expect(input.deployStage()).toBe('previewing');
      tap(ground, 'mouse');
      expect(input.deployStage()).toBe('none');
      expect(input.footprint()).toBeUndefined();
    });

    it('does not clear while a building is placed, but confirming it does (AC-BLD-002.12)', () => {
      if (!frame) throw new Error('no frame');
      placeBuilding(frame.state, 'campCentre', 'blue', 20, 34, { finished: true });
      tap(tank, 'mouse');
      expect(input.startPlacing('fuelPlant', false, { x: 0, y: 0 })).toBe(true);
      // A click on the camp centre, where nothing can be built, goes on placing.
      input.placement.follow(at({ x: 21, y: 35 }));
      empty(at({ x: 21, y: 35 }));
      expect(input.placement.active).toBe(true);
      expect(selected()).toEqual([tank.id]);
      input.placement.follow(at(ground));
      empty(at(ground));
      expect(input.placement.active).toBe(false);
      expect(sent).toMatchObject([{ type: 'construct' }]);
      expect(selected()).toEqual([]);
      doubleTap(ground, 'mouse');
      expect(selected()).toEqual([]);
    });

    it('does not clear when the click sets a rally point', () => {
      if (!frame) throw new Error('no frame');
      const barracks = placeBuilding(frame.state, 'barracks', 'blue', 25, 27, { finished: true });
      tap({ x: 26, y: 28 }, 'mouse');
      expect(input.startRally()).toBe(true);
      tap(ground, 'mouse');
      expect(selected()).toEqual([barracks.id]);
      expect(sent).toEqual([expect.objectContaining({ type: 'setRally' })]);
    });

    describe('by touch', () => {
      it('clears a selected building', () => {
        if (!frame) throw new Error('no frame');
        placeBuilding(frame.state, 'barracks', 'blue', 25, 27, { finished: true });
        tap({ x: 26, y: 28 });
        tap(ground);
        expect(selected()).toEqual([]);
        expect(sent).toEqual([]);
      });

      it('keeps a selected building when an enemy is tapped', () => {
        if (!frame) throw new Error('no frame');
        const barracks = placeBuilding(frame.state, 'barracks', 'blue', 25, 27, { finished: true });
        tap({ x: 26, y: 28 });
        tap(enemy);
        expect(selected()).toEqual([barracks.id]);
      });

      it('is still an order when units are selected', () => {
        tap(tank);
        tap(ground);
        expect(selected()).toEqual([tank.id]);
        expect(sent).toEqual([moveTo(26, 36, tank.id)]);
      });

      it('is still an order for a mobile camp whose place is shown', () => {
        if (!frame) throw new Error('no frame');
        const camp = createUnit(frame.state, 'mobileCamp', 'blue', 26.5, 29.5);
        tap(camp);
        input.startDeploy();
        tap(ground);
        expect(selected()).toEqual([camp.id]);
        expect(sent).toEqual([moveTo(26, 36, camp.id)]);
      });
    });
  });

  it('stops the selected units, which stay selected (AC-CTL-002.5)', () => {
    tap(tank);
    input.stop();
    expect(sent).toEqual([{ type: 'stop', faction: 'blue', unitIds: [tank.id] }]);
    expect(selected()).toEqual([tank.id]);
  });

  it('clears the selection on Escape, until it is disconnected (AC-CTL-001.6)', () => {
    const press = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    tap(tank);
    press('KeyE');
    expect(selected()).toEqual([tank.id]);
    press('Escape');
    expect(selected()).toEqual([]);
    tap(tank);
    input.disconnect();
    press('Escape');
    expect(selected()).toEqual([tank.id]);
  });

  it('takes no Escape while the keys are ignored', () => {
    const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    tap(tank);
    input.ignoreKeys = true;
    escape();
    expect(selected()).toEqual([tank.id]);
    input.ignoreKeys = false;
    escape();
    expect(selected()).toEqual([]);
  });

  it('tells of the M key, once however long it is held (AC-RAD-003.5)', () => {
    const press = (init: KeyboardEventInit) =>
      window.dispatchEvent(new KeyboardEvent('keydown', init));
    press({ key: 'm', code: 'KeyM' });
    expect(mapKeys).toBe(1);
    press({ key: 'm', code: 'KeyM', repeat: true });
    for (const held of ['ctrlKey', 'metaKey', 'altKey']) {
      press({ key: 'm', code: 'KeyM', [held]: true });
    }
    press({ key: 'n', code: 'KeyN' });
    // The comma of a French keyboard.
    press({ key: ',', code: 'KeyM' });
    expect(mapKeys).toBe(1);
    // With Caps Lock, on a French keyboard, and on a Ukrainian one.
    press({ key: 'M', code: 'KeyM' });
    press({ key: 'm', code: 'Semicolon' });
    press({ key: 'ь', code: 'KeyM' });
    expect(mapKeys).toBe(4);
    input.ignoreKeys = true;
    press({ key: 'm', code: 'KeyM' });
    expect(mapKeys).toBe(4);
  });

  describe('Escape with nothing left to end (AC-MIS-004.5, D-29.7)', () => {
    const escape = (init: KeyboardEventInit = {}) =>
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', ...init }));

    /** Presses until there is nothing left, and counts what each press ended. */
    function endsOnePerPress(...ended: (() => void)[]) {
      for (const expectEnded of ended) {
        escape();
        expectEnded();
        expect(asked).toBe(0);
      }
      escape();
      expect(asked).toBe(1);
    }

    function addBuilding(type: 'barracks' | 'campCentre', x: number, y: number) {
      if (!frame) throw new Error('no frame');
      return placeBuilding(frame.state, type, 'blue', x, y, { finished: true });
    }

    function addCamp() {
      if (!frame) throw new Error('no frame');
      return createUnit(frame.state, 'mobileCamp', 'blue', 26.5, 29.5);
    }

    it('asks to pause at once when nothing is selected', () => {
      escape();
      expect(asked).toBe(1);
    });

    it('clears selected units first', () => {
      tap(tank);
      endsOnePerPress(() => expect(selected()).toEqual([]));
    });

    it('clears a selected building first', () => {
      addBuilding('barracks', 25, 27);
      tap({ x: 26, y: 28 });
      expect(selected()).toHaveLength(1);
      endsOnePerPress(() => expect(selected()).toEqual([]));
    });

    it('ends placing, then the selection', () => {
      addBuilding('campCentre', 40, 40);
      tap(tank);
      expect(input.startPlacing('fuelPlant', false)).toBe(true);
      endsOnePerPress(
        () => {
          expect(input.placement.active).toBe(false);
          expect(selected()).toEqual([tank.id]);
        },
        () => expect(selected()).toEqual([]),
      );
    });

    it('ends setting a rally point, then the selection', () => {
      const barracks = addBuilding('barracks', 25, 27);
      tap({ x: 26, y: 28 });
      expect(input.startRally()).toBe(true);
      endsOnePerPress(
        () => {
          expect(input.rally.active).toBe(false);
          expect(selected()).toEqual([barracks.id]);
        },
        () => expect(selected()).toEqual([]),
      );
    });

    it('ends the preview of a camp about to deploy, then the selection (D-29.7)', () => {
      const camp = addCamp();
      tap(camp);
      input.startDeploy();
      endsOnePerPress(
        () => {
          expect(input.deployStage()).toBe('available');
          expect(input.footprint()).toBeUndefined();
          expect(selected()).toEqual([camp.id]);
        },
        () => expect(selected()).toEqual([]),
      );
    });

    it('takes no press for a preview that is over', () => {
      tap(addCamp());
      input.startDeploy();
      // Before the next frame, which would forget the preview.
      input.selection.clear();
      endsOnePerPress();
    });

    it('asks for nothing while the key is held down', () => {
      escape({ repeat: true });
      expect(asked).toBe(0);
    });

    it('asks for nothing while the keys are ignored', () => {
      input.ignoreKeys = true;
      escape();
      expect(asked).toBe(0);
    });
  });

  it('forgets units that are gone, and gives them no orders', () => {
    tap(tank);
    if (!frame) throw new Error('no frame');
    frame.state.units = frame.state.units.filter((unit) => unit !== tank);
    rightClick(ground);
    input.stop();
    expect(sent).toEqual([]);
    expect(input.marks.current).toEqual([]);
    input.update(16);
    expect(selected()).toEqual([]);
  });

  describe('with buildings', () => {
    const add = (faction: Faction, x: number, y: number) => {
      if (!frame) throw new Error('no frame');
      return placeBuilding(frame.state, 'barracks', faction, x, y, { finished: true });
    };

    it("selects the player's building by a tap, also with units selected (AC-CTL-001.1)", () => {
      const barracks = add('blue', 25, 27);
      tap(tank);
      tap({ x: 26.8, y: 28.8 });
      expect(selected()).toEqual([barracks.id]);
      expect(sent).toEqual([]);
    });

    it('gives no orders to a building, and treats a double tap on one as a tap', () => {
      const barracks = add('blue', 25, 27);
      add('blue', 25, 31);
      tap({ x: 26, y: 28 });
      doubleTap({ x: 26, y: 28 });
      expect(selected()).toEqual([barracks.id]);
      tap(ground);
      input.stop();
      expect(sent).toEqual([]);
      expect(input.marks.current).toEqual([]);
    });

    it('never selects an enemy building, or any building with a box (AC-CTL-001.4)', () => {
      add('red', 25, 27);
      add('blue', 25, 31);
      tap({ x: 26, y: 28 });
      expect(selected()).toEqual([]);
      input.handle({ type: 'boxEnd', from: at({ x: 24, y: 26 }), to: at({ x: 31, y: 34 }) });
      expect(selected()).toEqual([tank.id, squad.id]);
    });

    describe('and its rally point (AC-BLD-003.5)', () => {
      const setRally = (buildingId: number, x: number, y: number) => ({
        type: 'setRally',
        faction: 'blue',
        buildingId,
        x,
        y,
      });

      it('sets it by the button and then a tap on the map, which does not select or order', () => {
        const barracks = add('blue', 25, 27);
        tap({ x: 26, y: 28 });
        expect(input.startRally()).toBe(true);
        tap(tank);
        expect(sent).toEqual([setRally(barracks.id, 30, 30)]);
        expect(selected()).toEqual([barracks.id]);
        expect(input.rally.active).toBe(false);
        expect(input.marks.current).toEqual([]);
        // The second click of a double click is not about the map either.
        doubleTap(squad, 'mouse');
        expect(selected()).toEqual([barracks.id]);
        expect(sent).toHaveLength(1);
      });

      it('sounds like a move order, once, and only where the map is (AC-SND-001.1)', () => {
        add('blue', 25, 27);
        tap({ x: 26, y: 28 });
        input.startRally();
        tap({ x: -5, y: 30 });
        expect(heard).toEqual([]);
        tap(tank);
        doubleTap(tank, 'mouse');
        expect(heard).toEqual(['move']);
        rightClick(ground);
        expect(heard).toEqual(['move', 'move']);
      });

      it('sets it by a right click on the map when only the building is selected', () => {
        const barracks = add('blue', 25, 27);
        rightClick(ground);
        expect(sent).toEqual([]);
        tap({ x: 26, y: 28 }, 'mouse');
        rightClick(ground);
        expect(sent).toEqual([setRally(barracks.id, 26, 36)]);
        expect(selected()).toEqual([barracks.id]);
      });

      it('does not set it by a tap with touch, which is only meant for the button', () => {
        add('blue', 25, 27);
        tap({ x: 26, y: 28 });
        tap(ground);
        expect(sent).toEqual([]);
      });

      it('leaves a right click to the units when they are selected', () => {
        add('blue', 25, 27);
        tap(tank);
        rightClick(ground);
        expect(sent).toEqual([moveTo(26, 36, tank.id)]);
      });

      it('sends what is made and what is taken out of the queue (AC-BLD-003.2, 003.3)', () => {
        input.enqueue(9, 'rifleInfantry');
        input.dequeue(9, 1, 'rifleInfantry');
        expect(sent).toEqual([
          { type: 'enqueue', faction: 'blue', buildingId: 9, unitType: 'rifleInfantry' },
          { type: 'dequeue', faction: 'blue', buildingId: 9, index: 1, unitType: 'rifleInfantry' },
        ]);
      });

      it('takes out each queued unit that was pressed before the next tick, once (AC-BLD-003.3, AC-MIS-004.2)', () => {
        // The panel shows the old queue until then, which is long while the mission is paused.
        const mission = frame?.state;
        if (!mission) throw new Error('no mission');
        const building = placeBuilding(mission, 'barracks', 'blue', 40, 40, { finished: true });
        const old = ['rifleInfantry', 'rocketInfantry', 'rifleInfantry', 'rifleInfantry'] as const;
        building.production = { queue: [...old], progress: 0, rally: null };
        for (const index of [2, 0, 1, 0] as const) input.dequeue(building.id, index, old[index]);
        tick(mission, sent);
        expect(building.production.queue).toEqual(['rifleInfantry']);

        sent.length = 0;
        input.dequeue(building.id, 0, 'rifleInfantry');
        tick(mission, sent);
        expect(building.production.queue).toEqual([]);
      });

      it('is not started while a building is placed, and ends when one is', () => {
        add('blue', 25, 27);
        if (frame) placeBuilding(frame.state, 'campCentre', 'blue', 40, 40, { finished: true });
        tap({ x: 26, y: 28 });
        input.startRally();
        input.startPlacing('fuelPlant', false);
        expect(input.rally.active).toBe(false);
        expect(input.startRally()).toBe(false);
      });

      it('starts only for a production building', () => {
        expect(input.startRally()).toBe(false);
        tap(tank);
        expect(input.startRally()).toBe(false);
      });

      it('is left by Escape, which keeps the selection, and when the selection changes', () => {
        const barracks = add('blue', 25, 27);
        tap({ x: 26, y: 28 });
        input.startRally();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
        expect(input.rally.active).toBe(false);
        expect(selected()).toEqual([barracks.id]);
        input.startRally();
        input.clearSelection();
        tap(tank);
        expect(input.rally.active).toBe(false);
        expect(selected()).toEqual([tank.id]);
        tap(ground);
        expect(sent).toEqual([moveTo(26, 36, tank.id)]);
      });

      it('shows the point while the building is selected', () => {
        const barracks = add('blue', 25, 27);
        expect(input.rallyPoint()).toBeUndefined();
        tap({ x: 26, y: 28 });
        expect(input.rallyPoint()).toBeDefined();
        barracks.production = { queue: [], progress: 0, rally: { x: 3, y: 4 } };
        expect(input.rallyPoint()).toEqual({ x: 3, y: 4 });
        input.clearSelection();
        expect(input.rallyPoint()).toBeUndefined();
      });
    });

    describe("and red's broadcast tower (AC-BLD-007.2)", () => {
      const middle = { x: 26, y: 28 };
      const addTower = () => {
        if (!frame) throw new Error('no frame');
        const tower = placeBuilding(frame.state, 'broadcastTower', 'red', 25, 27, {
          finished: true,
        });
        rememberBuildings(frame.state);
        return tower;
      };

      it.each(['touch', 'mouse', 'pen'])('selects it by a tap with %s', (pointerType) => {
        const tower = addTower();
        tap(middle, pointerType);
        expect(selected()).toEqual([tower.id]);
        doubleTap(middle, pointerType);
        expect(selected()).toEqual([tower.id]);
        expect(sent).toEqual([]);
        input.update(16);
        expect(selected()).toEqual([tower.id]);
      });

      it('selects it in place of a building', () => {
        const tower = addTower();
        add('blue', 25, 31);
        tap({ x: 26, y: 32 });
        tap(middle);
        expect(selected()).toEqual([tower.id]);
      });

      it('attacks it by a tap with units selected, but selects it with the left mouse button', () => {
        const tower = addTower();
        tap(tank);
        tap(middle);
        expect(sent).toMatchObject([{ type: 'attack', targetId: tower.id }]);
        expect(selected()).toEqual([tank.id]);
        tap(middle, 'mouse');
        expect(sent).toHaveLength(1);
        expect(selected()).toEqual([tower.id]);
      });

      it('gives it no orders', () => {
        addTower();
        tap(middle);
        rightClick(ground);
        input.stop();
        expect(sent).toEqual([]);
        expect(input.startRally()).toBe(false);
      });

      it('takes a unit that stands in front of it, and not the tower', () => {
        addTower();
        Object.assign(enemy, { x: 25.5, prevX: 25.5, y: 27.5, prevY: 27.5 });
        tap(enemy);
        expect(selected()).toEqual([]);
      });

      it("keeps it selected when it becomes the player's", () => {
        const tower = addTower();
        tap(middle);
        if (!frame) throw new Error('no frame');
        tower.faction = 'blue';
        rememberBuildings(frame.state);
        input.update(16);
        expect(selected()).toEqual([tower.id]);
      });
    });

    describe("and green's gene clinic (AC-BLD-009.5)", () => {
      const middle = { x: 26, y: 28 };
      const addClinic = () => {
        if (!frame) throw new Error('no frame');
        const clinic = placeBuilding(frame.state, 'geneClinic', 'green', 25, 27, {
          finished: true,
        });
        rememberBuildings(frame.state);
        return clinic;
      };

      it.each(['touch', 'mouse', 'pen'])('selects it by a tap with %s', (pointerType) => {
        const clinic = addClinic();
        tap(middle, pointerType);
        expect(selected()).toEqual([clinic.id]);
        expect(sent).toEqual([]);
      });

      it('attacks it by a tap with units selected, but selects it with the left mouse button', () => {
        const clinic = addClinic();
        tap(tank);
        tap(middle);
        expect(sent).toMatchObject([{ type: 'attack', targetId: clinic.id }]);
        tap(middle, 'mouse');
        expect(selected()).toEqual([clinic.id]);
      });
    });

    it('keeps a building selected until it is gone', () => {
      const barracks = add('blue', 25, 27);
      tap({ x: 26, y: 28 });
      input.update(16);
      expect(selected()).toEqual([barracks.id]);
      if (!frame) throw new Error('no frame');
      frame.state.buildings = [];
      input.update(16);
      expect(selected()).toEqual([]);
    });
  });

  describe('deploying a mobile camp (AC-BLD-001.1, 001.2)', () => {
    let camp: Unit;
    const deploy = (...unitIds: number[]) => ({ type: 'deploy', faction: 'blue', unitIds });

    beforeEach(() => {
      if (!frame) throw new Error('no frame');
      camp = createUnit(frame.state, 'mobileCamp', 'blue', 26.5, 29.5);
    });

    it('offers to deploy only while a mobile camp of the player is selected', () => {
      expect(input.deployStage()).toBe('none');
      tap(tank);
      expect(input.deployStage()).toBe('none');
      tap(camp);
      expect(input.deployStage()).toBe('available');
      input.clearSelection();
      expect(input.deployStage()).toBe('none');
    });

    it('is not offered for the enemy camp', () => {
      if (!frame) throw new Error('no frame');
      createUnit(frame.state, 'mobileCamp', 'red', 36.5, 36.5);
      tap({ x: 36.5, y: 36.5 });
      expect(input.deployStage()).toBe('none');
    });

    it('shows the footprint and the area round it, and sends nothing, until confirmed', () => {
      tap(camp);
      input.startDeploy();
      expect(input.deployStage()).toBe('previewing');
      expect(input.footprint()).toEqual({
        area: { x: 17, y: 20, width: 19, height: 19 },
        tiles: Array.from({ length: 9 }, (_, i) => ({
          x: 25 + (i % 3),
          y: 28 + Math.floor(i / 3),
          allowed: true,
        })),
      });
      expect(input.deployFits()).toBe(true);
      expect(sent).toEqual([]);
    });

    it('shows nothing before the preview and after it', () => {
      tap(camp);
      expect(input.footprint()).toBeUndefined();
      input.startDeploy();
      input.cancelDeploy();
      expect(input.footprint()).toBeUndefined();
      expect(input.deployStage()).toBe('available');
    });

    it('marks the blocked tiles, and confirms nothing while one is in the way', () => {
      if (!frame) throw new Error('no frame');
      placeBuilding(frame.state, 'gunTurret', 'red', 27, 30, { finished: true });
      tap(camp);
      input.startDeploy();
      const blocked = input.footprint()?.tiles.filter(({ allowed }) => !allowed);
      expect(blocked).toEqual([{ x: 27, y: 30, allowed: false }]);
      expect(input.deployFits()).toBe(false);
      input.confirmDeploy();
      expect(sent).toEqual([]);
      // Still looking, so that the player can cancel.
      expect(input.deployStage()).toBe('previewing');
    });

    it('sends the command on confirming, and then shows no preview', () => {
      tap(camp);
      input.startDeploy();
      input.confirmDeploy();
      expect(sent).toEqual([deploy(camp.id)]);
      expect(input.deployStage()).toBe('none');
      expect(input.footprint()).toBeUndefined();
    });

    it('sounds like a move order when it is confirmed, once (AC-SND-001.1)', () => {
      tap(camp);
      input.confirmDeploy();
      input.startDeploy();
      expect(heard).toEqual([]);
      input.confirmDeploy();
      input.confirmDeploy();
      expect(heard).toEqual(['move']);
    });

    it('sounds refused when the camp centre no longer fits (AC-SND-001.1)', () => {
      if (!frame) throw new Error('no frame');
      tap(camp);
      input.startDeploy();
      placeBuilding(frame.state, 'gunTurret', 'red', 27, 30, { finished: true });
      input.confirmDeploy();
      expect(heard).toEqual(['refused']);
    });

    it('offers a camp again once the mission has refused to deploy it', () => {
      if (!frame) throw new Error('no frame');
      tap(camp);
      input.startDeploy();
      input.confirmDeploy();
      placeBuilding(frame.state, 'gunTurret', 'red', 27, 30, { finished: true });
      tick(frame.state, sent);
      expect(frame.state.units).toContain(camp);
      expect(input.deployStage()).toBe('available');
    });

    it('keeps the preview of a camp when an older camp is selected with it', () => {
      if (!frame) throw new Error('no frame');
      const second = createUnit(frame.state, 'mobileCamp', 'blue', 36.5, 36.5);
      input.selection.replace([second]);
      input.startDeploy();
      input.selection.replace([camp, second]);
      input.update(16);
      expect(input.deployStage()).toBe('previewing');
      input.confirmDeploy();
      expect(sent).toEqual([deploy(second.id)]);
    });

    it('sends nothing on confirming without a preview', () => {
      tap(camp);
      input.confirmDeploy();
      expect(sent).toEqual([]);
    });

    it('deploys only the camp that was previewed, though more are selected', () => {
      tap(camp);
      input.selection.replace([tank, camp]);
      input.startDeploy();
      input.confirmDeploy();
      expect(sent).toEqual([deploy(camp.id)]);
    });

    it('follows the camp when it moves', () => {
      tap(camp);
      input.startDeploy();
      if (!frame) throw new Error('no frame');
      camp.x = 30.5;
      camp.y = 25.5;
      expect(input.footprint()?.tiles[0]).toEqual({ x: 29, y: 24, allowed: true });
      expect(input.footprint()?.area).toEqual({ x: 21, y: 16, width: 19, height: 19 });
    });

    it('ends when the camp is destroyed or gone, or is no longer selected', () => {
      tap(camp);
      input.startDeploy();
      if (!frame) throw new Error('no frame');
      frame.state.units = frame.state.units.filter((unit) => unit !== camp);
      input.update(16);
      expect(input.deployStage()).toBe('none');
      expect(input.footprint()).toBeUndefined();
      input.confirmDeploy();
      expect(sent).toEqual([]);

      const second = createUnit(frame.state, 'mobileCamp', 'blue', 26.5, 29.5);
      tap(second);
      input.startDeploy();
      second.health = 0;
      input.update(16);
      expect(input.footprint()).toBeUndefined();

      const third = createUnit(frame.state, 'mobileCamp', 'blue', 26.5, 29.5);
      tap(third);
      input.startDeploy();
      tap(tank);
      input.update(16);
      expect(input.deployStage()).toBe('none');
      expect(input.footprint()).toBeUndefined();
      input.confirmDeploy();
      expect(sent).toEqual([]);
    });

    it('is cancelled by clearing the selection', () => {
      tap(camp);
      input.startDeploy();
      input.clearSelection();
      input.update(16);
      expect(input.footprint()).toBeUndefined();
      // Selecting it again doesn't bring the preview back.
      tap(camp);
      expect(input.deployStage()).toBe('available');
    });

    it('cannot start without a camp selected', () => {
      tap(tank);
      input.startDeploy();
      expect(input.deployStage()).toBe('none');
      expect(input.footprint()).toBeUndefined();
    });

    describe('or mechs (AC-UNT-011.2, 011.3)', () => {
      const add = (x: number, y = 35.5) => {
        if (!frame) throw new Error('no frame');
        return createUnit(frame.state, 'mech', 'blue', x, y);
      };

      it('shows the tile of every mech that is selected, and deploys them together', () => {
        const mechs = [add(24.5), add(26.5)];
        input.selection.replace([tank, ...mechs]);
        expect(input.deployStage()).toBe('available');
        expect(input.deployMechs()).toBe(2);
        input.startDeploy();
        expect(input.footprint()).toEqual({
          area: undefined,
          apart: true,
          tiles: [
            { x: 24, y: 35, allowed: true },
            { x: 26, y: 35, allowed: true },
          ],
        });
        input.confirmDeploy();
        expect(sent).toEqual([deploy(...mechs.map(({ id }) => id))]);
        expect(heard).toEqual(['move']);
        expect(input.deployStage()).toBe('none');
      });

      it('is about the mobile camp alone if one is selected too', () => {
        const mech = add(24.5);
        input.selection.replace([mech, camp]);
        expect(input.deployMechs()).toBe(0);
        input.startDeploy();
        expect(input.footprint()?.tiles).toHaveLength(9);
        input.confirmDeploy();
        expect(sent).toEqual([deploy(camp.id)]);
      });

      it('confirms as long as one of them can, and refuses if none can', () => {
        if (!frame) throw new Error('no frame');
        const { map } = frame.state;
        const [onIce, free] = [add(24.5), add(26.5)] as const;
        map.tiles[tileIndex(map, 24, 35)] = TileKind.Ice;
        input.selection.replace([onIce]);
        input.startDeploy();
        expect(input.deployFits()).toBe(false);
        input.confirmDeploy();
        expect(sent).toEqual([]);
        expect(heard).toEqual(['refused']);
        input.cancelDeploy();
        input.selection.replace([onIce, free]);
        input.startDeploy();
        expect(input.deployFits()).toBe(true);
        input.confirmDeploy();
        // The mission skips the one on ice, and says so.
        expect(sent).toEqual([deploy(onIce.id, free.id)]);
      });

      it('goes on with the others when one of them is destroyed', () => {
        const [first, second] = [add(24.5), add(26.5)] as const;
        input.selection.replace([first, second]);
        input.startDeploy();
        first.health = 0;
        input.update(16);
        expect(input.deployStage()).toBe('previewing');
        expect(input.footprint()?.tiles).toEqual([{ x: 26, y: 35, allowed: true }]);
      });

      it('offers nothing for one that is deployed, which can still be selected but takes no orders', () => {
        const mech = add(24.5);
        mech.deployed = { readyTick: 0 };
        tap(mech);
        expect(selected()).toEqual([mech.id]);
        expect(input.deployStage()).toBe('none');
        expect(input.hasUnits()).toBe(false);
        rightClick(ground);
        input.stop();
        expect(sent).toEqual([]);
      });

      it('sends an order to the rest of a group with a deployed one', () => {
        const mech = add(24.5);
        mech.deployed = { readyTick: 0 };
        input.selection.replace([mech, tank]);
        rightClick(ground);
        expect(sent).toEqual([moveTo(ground.x, ground.y, tank.id)]);
      });
    });

    it('keeps the area inside the map', () => {
      if (!frame) throw new Error('no frame');
      camp.x = 2.5;
      camp.y = 2.5;
      input.selection.replace([camp]);
      input.startDeploy();
      expect(input.footprint()?.area).toEqual({ x: 0, y: 0, width: 12, height: 12 });
    });
  });

  it('does nothing before there is a view', () => {
    frame = undefined;
    input.handle({ type: 'tap', x: 10, y: 10, pointerType: 'touch' });
    input.handle({ type: 'order', x: 10, y: 10 });
    input.handle({ type: 'boxEnd', from: { x: 0, y: 0 }, to: { x: 400, y: 300 } });
    input.stop();
    input.update(16);
    expect(selected()).toEqual([]);
    expect(sent).toEqual([]);
  });
});

describe('MissionInput while a building is placed', () => {
  let frame: FrameInput | undefined;
  let sent: Command[];
  let input: MissionInput;
  let tank: Unit;

  beforeEach(() => {
    const row = '.'.repeat(39);
    const state = missionOn(`B${row}`, ...Array<string>(22).fill(`.${row}`), `${row}R`);
    placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: true });
    tank = createUnit(state, 'mainTank', 'blue', 20, 15);
    const camera = { centre: { x: 16, y: 12 }, zoom: 20, viewport: { width: 400, height: 300 } };
    sent = [];
    input = new MissionInput(
      () => frame,
      (command) => sent.push(command),
    );
    frame = {
      camera,
      state,
      alpha: 0,
      marks: input.marks.current,
      box: undefined,
      selected: input.selection.ids(),
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
    };
    input.handle({ type: 'tap', ...at(tank), pointerType: 'touch' });
  });

  afterEach(() => input.disconnect());

  function at(place: Point) {
    if (!frame) throw new Error('no frame');
    return worldToScreen(frame.camera, place);
  }
  const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));

  const selected = () => [...input.selection.ids()];
  /** Chooses a fuel plant with the mouse and takes it to a place. */
  const holdAt = (place: Point) => {
    expect(input.startPlacing('fuelPlant', false, { x: 0, y: 0 })).toBe(true);
    input.placement.follow(at(place));
  };
  const click = (place: Point) => input.handle({ type: 'tap', ...at(place), pointerType: 'mouse' });
  const secondClick = (place: Point) =>
    input.handle({ type: 'doubleTap', ...at(place), pointerType: 'mouse' });
  const free = { x: 15, y: 9 };
  /** On the camp centre, where nothing can be built. */
  const taken = { x: 11, y: 9 };

  it('places with a click, and neither selects nor orders (AC-BLD-002.4)', () => {
    holdAt(free);
    click(free);
    expect(sent).toMatchObject([{ type: 'construct', buildingType: 'fuelPlant', x: 14, y: 8 }]);
    expect(selected()).toEqual([]);
    expect(input.marks.current).toEqual([]);
  });

  it.each([
    ['a click', () => click(free)],
    ['confirm(), which the confirm button calls', () => input.placement.confirm()],
  ])('clears the selection when a building is confirmed by %s (AC-BLD-002.12)', (_, confirm) => {
    holdAt(free);
    expect(selected()).toEqual([tank.id]);
    confirm();
    expect(sent).toMatchObject([{ type: 'construct' }]);
    expect(selected()).toEqual([]);
  });

  it('clears a selected camp centre also when the building belongs to another (D-22.8)', () => {
    if (!frame) throw new Error('no frame');
    const second = placeBuilding(frame.state, 'campCentre', 'blue', 30, 8, { finished: true });
    input.selection.replace([{ id: second.id }]);
    holdAt(free);
    click(free);
    expect(sent).toMatchObject([{ type: 'construct' }]);
    expect(selected()).toEqual([]);
  });

  describe('keeps the selected camp centre', () => {
    let centreId: number;

    beforeEach(() => {
      input.handle({ type: 'tap', ...at(taken), pointerType: 'touch' });
      [centreId = -1] = selected();
      expect(centreId).not.toBe(tank.id);
      expect(selected()).toHaveLength(1);
    });

    it.each([
      ['Escape', () => escape()],
      ['a right click', () => input.handle({ type: 'order', ...at(free) })],
      ['the cancel button', () => input.placement.cancel()],
    ])('when placing is cancelled by %s (D-22.5)', (_, cancel) => {
      holdAt(free);
      cancel();
      expect(input.placement.active).toBe(false);
      expect(selected()).toEqual([centreId]);
      expect(sent).toEqual([]);
    });

    it.each([
      ['a click', () => click(taken)],
      ['confirm()', () => input.placement.confirm()],
    ])('and goes on placing after %s where it is not allowed (D-22.4)', (_, confirm) => {
      holdAt(taken);
      confirm();
      expect(input.placement.active).toBe(true);
      expect(selected()).toEqual([centreId]);
      expect(sent).toEqual([]);
    });
  });

  it('does not select with the second click of a double click that placed it, also on a unit', () => {
    if (!frame) throw new Error('no frame');
    const other = createUnit(frame.state, 'rifleInfantry', 'blue', 15, 9);
    holdAt(other);
    click(other);
    expect(input.placement.active).toBe(false);
    secondClick(other);
    expect(selected()).toEqual([]);
    click(other);
    secondClick(other);
    expect(selected()).toEqual([other.id]);
  });

  it('does not select the camp centre with the second click of a double click that placed', () => {
    // A click places where the mouse is, so the camp centre comes under it afterwards, as
    // when a key moves the map between the two clicks.
    holdAt(free);
    click(free);
    secondClick(taken);
    expect(selected()).toEqual([]);
  });

  it('keeps the selection while Escape is held down', () => {
    input.startPlacing('fuelPlant', false);
    escape();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', repeat: true }));
    expect([...input.selection.ids()]).toEqual([tank.id]);
  });

  it('cancels with a right click without giving an order', () => {
    input.startPlacing('fuelPlant', false);
    input.handle({ type: 'order', ...at({ x: 15, y: 15 }) });
    expect(input.placement.active).toBe(false);
    expect(sent).toEqual([]);
    expect(input.marks.current).toEqual([]);
  });

  it('cancels with Escape and keeps the selection, which the next Escape clears', () => {
    input.startPlacing('fuelPlant', false);
    escape();
    expect(input.placement.active).toBe(false);
    expect([...input.selection.ids()]).toEqual([tank.id]);
    escape();
    expect(input.selection.ids().size).toBe(0);
  });

  it('draws the footprint of the building, and no box', () => {
    input.handle({ type: 'box', from: { x: 0, y: 0 }, to: { x: 50, y: 50 } });
    input.startPlacing('fuelPlant', false);
    expect(input.box).toBeUndefined();
    expect(input.footprint()?.tiles).toHaveLength(4);
    input.handle({ type: 'box', from: { x: 0, y: 0 }, to: { x: 50, y: 50 } });
    expect(input.box).toBeUndefined();
  });

  it('selects nothing with the rest of a drag whose line of walls was cancelled', () => {
    const drag = { from: at({ x: 8, y: 3 }), to: at({ x: 30, y: 20 }) };
    input.startPlacing('wall', false);
    input.handle({ type: 'box', ...drag });
    escape();
    expect(input.placement.active).toBe(false);
    input.handle({ type: 'box', ...drag });
    expect(input.box).toBeUndefined();
    const before = selected();
    input.selection.clear();
    input.handle({ type: 'boxEnd', ...drag });
    expect(selected()).toEqual([]);
    // The next one is a box again.
    input.handle({ type: 'box', ...drag });
    expect(input.box).toEqual(drag);
    input.handle({ type: 'boxEnd', ...drag });
    expect(selected()).toEqual(before);
  });

  it('offers no deployment meanwhile, and stops showing one', () => {
    if (!frame) throw new Error('no frame');
    const camp = createUnit(frame.state, 'mobileCamp', 'blue', 24, 15);
    input.handle({ type: 'tap', ...at(camp), pointerType: 'touch' });
    input.startDeploy();
    input.startPlacing('fuelPlant', false);
    expect(input.deployStage()).toBe('none');
    input.placement.cancel();
    expect(input.deployStage()).toBe('available');
  });

  it('sends the cancel command of an unfinished building', () => {
    input.cancelConstruction(7);
    expect(sent).toEqual([{ type: 'cancelConstruction', faction: 'blue', buildingId: 7 }]);
  });
});

describe('MissionInput where the player sees only part of the map (REQ-MAP-003)', () => {
  function setUp({ fogHidden = false } = {}) {
    const row = '.'.repeat(63);
    const state = coveredMissionOn(`B${row}`, ...Array<string>(62).fill(`.${row}`), `${row}R`);
    const camera = { centre: { x: 32, y: 32 }, zoom: 20, viewport: { width: 400, height: 300 } };
    const sent: Command[] = [];
    // The frame that was drawn last, as the mission screen hands it over.
    const view = { camera, state, alpha: 1, fogHidden };
    const input = new MissionInput(
      () => view,
      (command) => sent.push(command),
    );
    onTestFinished(() => input.disconnect());
    const tap = (place: Point, pointerType = 'touch') =>
      input.handle({ type: 'tap', ...worldToScreen(camera, place), pointerType });
    return { state, camera, sent, input, tap };
  }

  it('gives a move order where an unseen enemy stands (AC-MAP-003.2)', () => {
    const { state, sent, input, tap } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 25.5, 30.5);
    const enemy = createUnit(state, 'mainTank', 'red', 38.5, 30.5);
    look(state);
    tap(tank);
    tap(enemy);
    expect(sent).toMatchObject([{ type: 'move', x: 38.5, y: 30.5 }]);
    expect(input.marks.current).toMatchObject([{ kind: 'move' }]);
    createUnit(state, 'rifleInfantry', 'blue', 34.5, 30.5);
    look(state);
    tap(enemy);
    expect(sent.at(-1)).toMatchObject({ type: 'attack', targetId: enemy.id });
  });

  it('still gives a move order by a right click there with the fog hidden (AC-APP-006.4)', () => {
    const { state, camera, sent, input, tap } = setUp({ fogHidden: true });
    const tank = createUnit(state, 'mainTank', 'blue', 25.5, 30.5);
    const enemy = createUnit(state, 'mainTank', 'red', 38.5, 30.5);
    look(state);
    tap(tank, 'mouse');
    input.handle({ type: 'order', ...worldToScreen(camera, enemy) });
    expect(sent).toMatchObject([{ type: 'move', x: 38.5, y: 30.5 }]);
  });

  it('keeps a remembered broadcast tower selected until the player sees that it is gone', () => {
    const { state, input, tap } = setUp();
    placeBuilding(state, 'broadcastTower', 'red', 30, 30, { finished: true });
    const scout = createUnit(state, 'rifleInfantry', 'blue', 27.5, 30.5);
    const lookAgain = () => {
      look(state);
      rememberBuildings(state);
      input.update(16);
    };
    tap({ x: 31, y: 31 }, 'mouse');
    expect(input.selection.ids().size).toBe(0);
    lookAgain();
    scout.x = 5.5;
    lookAgain();
    tap({ x: 31, y: 31 }, 'mouse');
    expect(input.selection.ids().size).toBe(1);
    state.buildings = [];
    lookAgain();
    expect(input.selection.ids().size).toBe(1);
    scout.x = 27.5;
    lookAgain();
    expect(input.selection.ids().size).toBe(0);
  });

  it('clears the selection by a click where an unseen enemy stands (AC-CTL-001.6, D-13.8)', () => {
    const { state, input, tap } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 25.5, 30.5);
    const enemy = createUnit(state, 'mainTank', 'red', 38.5, 30.5);
    look(state);
    tap(tank, 'mouse');
    tap(enemy, 'mouse');
    expect([...input.selection.ids()]).toEqual([]);
    createUnit(state, 'rifleInfantry', 'blue', 34.5, 30.5);
    look(state);
    tap(tank, 'mouse');
    tap(enemy, 'mouse');
    expect([...input.selection.ids()]).toEqual([tank.id]);
  });

  it("selects the player's unit although an unseen enemy is closer to the tap", () => {
    const { state, input, tap } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 30.5, 30.5);
    createUnit(state, 'mainTank', 'red', 31.5, 30.5);
    look(state);
    const between = { x: 31.2, y: 30.5 };
    tap(between);
    expect([...input.selection.ids()]).toEqual([]);
    // Next to each other the two would see each other, so what blue sees is taken away.
    state.vision.blue.watchers.fill(0);
    tap(between);
    expect([...input.selection.ids()]).toEqual([tank.id]);
  });

  /** A tank of blue, and a barracks of red that blue remembers but doesn't see any more. */
  function setUpRemembered(options?: { fogHidden: boolean }) {
    const setup = setUp(options);
    const { state } = setup;
    const tank = createUnit(state, 'mainTank', 'blue', 31.5, 30.5);
    const barracks = placeBuilding(state, 'barracks', 'red', 37, 30, { finished: true });
    look(state);
    rememberBuildings(state);
    tank.x = tank.prevX = 25.5;
    look(state);
    rememberBuildings(state);
    expect(state.vision.blue.remembered).toHaveLength(1);
    expect(canSee(state, 'blue', barracks)).toBe(false);
    return { ...setup, tank, barracks, middle: { x: 38, y: 31 } };
  }

  it('attacks a building that is only remembered by a tap (AC-CTL-002.7)', () => {
    const { sent, input, tap, tank, barracks, middle } = setUpRemembered();
    tap(tank);
    tap(middle);
    expect(sent).toEqual([
      { type: 'attack', faction: 'blue', unitIds: [tank.id], targetId: barracks.id },
    ]);
    expect(input.marks.current).toMatchObject([{ kind: 'attack', ...middle }]);
  });

  it.each([false, true])(
    'attacks it by a right click, with the fog hidden: %s (AC-CTL-002.7)',
    (fogHidden) => {
      const { camera, sent, input, tap, tank, barracks, middle } = setUpRemembered({ fogHidden });
      tap(tank, 'mouse');
      input.handle({ type: 'order', ...worldToScreen(camera, middle) });
      expect(sent).toMatchObject([{ type: 'attack', targetId: barracks.id }]);
      expect(input.marks.current).toMatchObject([{ kind: 'attack', ...middle }]);
    },
  );

  it('attacks it in the same way when it is gone, until that is seen (D-27.4)', () => {
    const { state, sent, tap, tank, barracks, middle } = setUpRemembered();
    state.buildings = [];
    tap(tank);
    tap(middle);
    expect(sent).toMatchObject([{ type: 'attack', targetId: barracks.id }]);
    createUnit(state, 'rifleInfantry', 'blue', 34.5, 34.5);
    look(state);
    rememberBuildings(state);
    tap(middle);
    expect(sent.at(-1)).toMatchObject({ type: 'move', ...middle });
  });

  it('keeps the selection by a left click on a remembered building (D-13.11)', () => {
    const { sent, input, tap, tank, middle } = setUpRemembered();
    tap(tank, 'mouse');
    tap(middle, 'mouse');
    expect([...input.selection.ids()]).toEqual([tank.id]);
    expect(sent).toEqual([]);
  });

  it('gives a move order where a building stands that was never seen (AC-MAP-003.2)', () => {
    const { state, sent, tap } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 25.5, 30.5);
    placeBuilding(state, 'barracks', 'red', 37, 30, { finished: true });
    look(state);
    rememberBuildings(state);
    tap(tank);
    tap({ x: 38, y: 31 });
    expect(sent).toMatchObject([{ type: 'move', x: 38, y: 31 }]);
  });

  it('sends harvesters to a field only once it has been seen (AC-ECO-002.1)', () => {
    const { state, sent, tap } = setUp();
    const harvester = createUnit(state, 'harvester', 'blue', 25.5, 30.5);
    const field = tileIndex(state.map, 36, 30);
    state.map.tiles[field] = TileKind.Substrate;
    state.map.substrate[field] = 100;
    look(state);
    tap(harvester);
    tap({ x: 36.5, y: 30.5 });
    expect(sent.at(-1)).toMatchObject({ type: 'move' });
    createUnit(state, 'rifleInfantry', 'blue', 40.5, 34.5);
    look(state);
    tap({ x: 36.5, y: 30.5 });
    expect(sent.at(-1)).toMatchObject({ type: 'gather' });
  });
});
