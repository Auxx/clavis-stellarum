import { TICK_RATE } from '../../game/clock';
import { flareLight } from '../../game/economy/flares';
import { factionFuel, type FuelBalance } from '../../game/economy/fuel';
import type { Building } from '../../game/buildings/building';
import { type Faction, FACTIONS } from '../../game/faction';
import { isCalm, isLeftInPeace, soldiersShown, type Unit } from '../../game/units/unit';
import { BuildingMotion, isWorkingType } from './building-motion';
import {
  BUILDING_ART,
  BUILDING_MARK_GAP,
  BUILDING_STEPS,
  type BuildingArt,
  BuildingSpriteCache,
  buildingMargin,
  DISH_SHADOW_OFFSET,
  DISH_Y,
  drawBankCharge,
  drawPumpWaves,
  drillAngle,
  FUEL_DIMMING,
  type FuelLook,
  fuelLookOf,
  GUN_SHADOW_OFFSET,
  LIGHT_Y,
  lightOpacity,
  lightX,
  RIG_DRILL_Y,
  officeLookOf,
  rigLookOf,
  stepOf,
} from './building-sprites';
import { chargeShare } from '../../game/economy/overcharge';
import { drawBusySigns } from './busy-signs';
import { drawExplosions } from './effects';
import { Fog } from './fog';
import { drawFuelSigns } from './fuel-signs';
import { drawFlareHeat } from './flare-heat';
import { drawFootprintOverlay } from './footprint-overlay';
import { drawGoalMarks } from './goal-marks';
import { drawScorchMarks } from './ground-marks';
import { drawRuinMarks } from './ruin-marks';
import { drawHealingSigns } from './healing-signs';
import { drawDusk, drawFlareLight } from './lighting';
import { drawOverchargeSigns } from './overcharge-signs';
import { drawRallyMark } from './rally-marks';
import { lungeForward, recoilBack } from './recoil';
import { drawRangeOutlines, drawSupportReach } from './range-outlines';
import { blend, blendAngle } from './interpolate';
import { drawMuzzleFlashes } from './muzzle-flash';
import { PALETTE, SHADOW_OPACITY } from './palette';
import { drawRepairs } from './repair-sparks';
import { WallJoins } from './wall-joins';
import {
  collectShownBuildings,
  type ShownBuilding,
  shownFuel,
  shownHealthLeft,
} from './remembered-buildings';
import type { FrameInput, Renderer } from './renderer';
import { drawShelterMarks } from './shelter-marks';
import { drawShieldHits, drawShields } from './shield-marks';
import { drawSelectionBox } from './selection-box';
import {
  drawBuildingHealthBars,
  drawBuildingRings,
  drawHealthBars,
  drawSelectionRings,
} from './selection-marks';
import { drawShells } from './shells';
import { drawShots } from './shots';
import { levelFor, type SpriteArt, SpriteCache, type SpriteLayer } from './sprite-cache';
import { drawTargetMarks } from './target-marks';
import { drawWorkerSigns } from './worker-signs';
import { type BuildingType, VALUES } from '../../game/values';
import { canSee, isPlaceInSight } from '../../game/vision';
import { JungleGlow } from './jungle-glow';
import { drawTerrain } from './terrain-art';
import {
  type CanvasFactory,
  createCanvas,
  type DrawTiles,
  get2d,
  TerrainCache,
} from './terrain-cache';
import { TyreLayer } from './tyre-layer';
import {
  ART_SCALE,
  deployStep,
  mechFrame,
  bedPulse,
  GEAR_TYPE,
  gearFrame,
  gearBits,
  isBedPulsing,
  isSquad,
  MARK_HEIGHT,
  mutatedMargin,
  mutationBits,
  RISE_STEPS,
  hullFrame,
  riseStep,
  risingLegs,
  SHADE_OFFSET,
  SHADOW_OFFSET,
  TOP_OFFSET,
  UNIT_ART,
  UNIT_MARGIN,
  unitParts,
} from './unit-sprites';

const NO_OFFSETS = {
  gear: { x: 0, y: 0 },
  hull: { x: 0, y: 0 },
  gun: { x: 0, y: 0 },
  turret: { x: 0, y: 0 },
};
/** Where each layer of a part is moved to on the screen, in tiles. */
const LAYER_OFFSET = {
  shadow: SHADOW_OFFSET,
  shade: SHADE_OFFSET,
  body: NO_OFFSETS,
  glow: NO_OFFSETS,
  top: TOP_OFFSET,
};

/** Draws the mission with Canvas 2D (A-1.4). */
export class CanvasRenderer implements Renderer {
  private readonly context: CanvasRenderingContext2D;
  private readonly terrain: TerrainCache;
  private readonly tyres: TyreLayer;
  private readonly glow: JungleGlow;
  private readonly sprites: SpriteCache;
  private readonly buildingSprites: BuildingSpriteCache;
  /** The buildings on screen in this frame, so that they are found once for all their passes. */
  private readonly visibleBuildings: ShownBuilding[] = [];
  /** All buildings to draw, on screen or not. Reused in every frame. */
  private readonly known: ShownBuilding[] = [];
  /** The buildings of each faction, which decide how much fuel it has. Reused too. */
  private readonly byFaction: Record<Faction, Building[]> = { blue: [], red: [], green: [] };
  /** The fuel in this frame of the player, and of the others with the fog hidden. Reused too. */
  private readonly fuel = {} as Record<Faction, FuelBalance>;
  /** The selected buildings whose health shows in this frame. Reused too. */
  private readonly withHealth: Building[] = [];
  private readonly joins = new WallJoins();
  private readonly fog: Fog;
  /** The units on screen in this frame, so that they are found once and not three times. */
  private readonly visible: Unit[] = [];
  private pixelRatio = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    canvasFactory: CanvasFactory = createCanvas,
    drawTiles: DrawTiles = drawTerrain,
    art: SpriteArt = UNIT_ART,
    /**
     * Only what this faction sees is drawn, unless the fog is hidden, and what is of others
     * gets the mark of an enemy. The player is blue for now.
     */
    private readonly playerFaction: Faction = 'blue',
    buildingArt: BuildingArt = BUILDING_ART,
  ) {
    this.context = get2d(canvas);
    this.terrain = new TerrainCache(canvasFactory, drawTiles);
    this.tyres = new TyreLayer(canvasFactory);
    this.glow = new JungleGlow(canvasFactory);
    this.sprites = new SpriteCache(canvasFactory, art);
    this.fog = new Fog(canvasFactory, playerFaction);
    this.buildingSprites = new BuildingSpriteCache(canvasFactory, buildingArt);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
  }

  render(frame: FrameInput): void {
    const { canvas, context } = this;
    const { camera, state, marks, shots, box, selected, footprint, rally } = frame;
    // The map doesn't cover the whole screen when it is zoomed out.
    context.fillStyle = PALETTE.outsideMap;
    context.fillRect(0, 0, canvas.width, canvas.height);
    this.terrain.draw(context, state.map, camera, this.pixelRatio);
    if (frame.groundMarks) {
      const { groundMarks } = frame;
      this.tyres.draw(context, groundMarks, state.tick, state.map, camera, this.pixelRatio);
      drawScorchMarks(context, groundMarks.scorches, state.tick, camera, this.pixelRatio);
    }
    // On the terrain and its marks only, so that units and buildings keep their own colours.
    drawDusk(context, state.map.dark, canvas.width, canvas.height);
    // Over the dusk, which would swallow it, and under all that stands on the map.
    const seconds = frame.lessMotion ? undefined : (state.tick + frame.alpha) / TICK_RATE;
    this.glow.draw(context, state.map, camera, this.pixelRatio, seconds);
    // In its own colours as buildings are, and over the glow of the plants that grew under the building.
    drawRuinMarks(context, state.ruins, camera, this.pixelRatio, this.buildingSprites);
    const strength = state.flare?.strength ?? 'ordinary';
    drawFlareLight(context, flareLight(state), strength, canvas.width, canvas.height);
    if (!frame.artOnly) this.drawShieldMarks(frame);
    this.drawBuildings(frame, camera.zoom * this.pixelRatio);
    // Under the units, like a shadow. Round those of enemies as the player knows them.
    drawBuildingRings(context, this.known, selected, camera, this.pixelRatio);
    drawSelectionRings(context, state.units, selected, camera, frame.alpha, this.pixelRatio);
    this.drawUnits(frame, camera.zoom * this.pixelRatio);
    if (!frame.artOnly) this.drawBuildingMarks(frame, camera.zoom * this.pixelRatio);
    // Over all that stands on the map, and under what tells the player something. Shots need no
    // hiding: in every one the player has a part, or sees it. Nor do the flashes at the muzzles,
    // which show with the shots, nor explosions, which are recorded only if the player saw them.
    if (!frame.fogHidden) this.fog.draw(context, state, camera, this.pixelRatio);
    // Over the fog, so that the shelter the player has found shows on dimmed ground too. It
    // is only for discovered shelter, so that it doesn't give away what isn't.
    drawShelterMarks(
      context,
      state,
      this.playerFaction,
      camera,
      frame.fogHidden === true,
      this.pixelRatio,
    );
    // Over the fog, which it reaches into.
    drawSupportReach(context, this.known, selected, this.fuel, camera, this.pixelRatio);
    // Over the fog, because a unit sees and reaches into what is covered too.
    if (frame.ranges) {
      drawRangeOutlines(
        context,
        state.units,
        state.buildings,
        selected,
        frame.weaponRanges ?? state.ranges,
        camera,
        frame.alpha,
        this.pixelRatio,
      );
    }
    // Over the fog like other shots, but only where the player sees the place where one will land.
    drawShells(
      context,
      state,
      this.playerFaction,
      camera,
      frame.alpha,
      this.pixelRatio,
      frame.fogHidden,
    );
    drawExplosions(context, frame.explosions, camera, this.pixelRatio);
    drawShots(context, shots, camera, this.pixelRatio);
    // With the shots, so that a flash shows whenever its shot does.
    context.globalAlpha = 1;
    drawMuzzleFlashes(
      context,
      state,
      shots,
      state.units,
      frame.aim,
      camera,
      frame.alpha,
      this.pixelRatio,
    );
    context.globalAlpha = 1;
    // Over the fog, because it shows what the player's own buildings are doing, and under the
    // bars, which say more.
    drawBusySigns(context, state, this.playerFaction, camera, frame.alpha, this.pixelRatio);
    drawOverchargeSigns(context, state, this.playerFaction, camera, frame.alpha, this.pixelRatio);
    // With the bars, beside which they stand, and only over units that are seen.
    drawHealingSigns(
      context,
      state,
      this.playerFaction,
      camera,
      frame.alpha,
      this.pixelRatio,
      frame.fogHidden === true,
    );
    if (!frame.artOnly) {
      drawWorkerSigns(
        context,
        state,
        this.playerFaction,
        camera,
        frame.alpha,
        this.pixelRatio,
        frame.fogHidden === true,
      );
    }
    // Over the fog too, and on an enemy's building as it was last seen (D-47.4). The artwork
    // screen shows buildings as they are with enough fuel (AC-APP-009.4).
    if (!frame.artOnly) {
      drawFuelSigns(context, this.visibleBuildings, this.fuel, camera, this.pixelRatio);
    }
    // Of the units that are seen, and only those, and with the bars that the selection doesn't draw.
    drawFlareHeat(context, state, this.visible, selected, camera, frame.alpha, this.pixelRatio);
    // Every bot and target, not only the units on screen: one of the two may be off it.
    drawRepairs(
      context,
      state,
      this.playerFaction,
      selected,
      camera,
      frame.alpha,
      this.pixelRatio,
      frame.fogHidden === true,
    );
    drawHealthBars(context, state, state.units, selected, camera, frame.alpha, this.pixelRatio);
    this.drawBuildingHealth(frame);
    if (footprint) drawFootprintOverlay(context, footprint, camera, this.pixelRatio);
    drawRallyMark(context, rally, camera, this.pixelRatio);
    // Over the units, because an order can go to a place among them.
    drawTargetMarks(context, marks, camera, this.pixelRatio);
    context.globalAlpha = 1;
    // Over the fog and all that is on the map, because the player is told of these places.
    drawGoalMarks(context, state, camera, frame.alpha, this.pixelRatio, frame.goalPulse);
    if (box) drawSelectionBox(context, box, this.pixelRatio);
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Draws the shields and what they have just stopped, on the ground under all that stands on it. */
  private drawShieldMarks({ state, camera, alpha, fogHidden, shieldHits }: FrameInput): void {
    const { context, playerFaction, pixelRatio } = this;
    const all = fogHidden === true;
    drawShields(context, state, playerFaction, camera, alpha, pixelRatio, all);
    if (!shieldHits) return;
    drawShieldHits(context, state, playerFaction, shieldHits, camera, alpha, pixelRatio, all);
    context.globalAlpha = 1;
  }

  /**
   * Draws the buildings on screen, those of enemies as last seen, or all as they are now with
   * the fog hidden: every shadow first, so that none lies over a roof, then each building,
   * with its gun if it is a turret, and what moves on it while it works. They are under the units.
   */
  private drawBuildings(frame: FrameInput, scale: number): void {
    const { camera, state, fogHidden, alpha, aim, artOnly } = frame;
    const motion = frame.lessMotion ? undefined : frame.buildingMotion;
    const { context, visibleBuildings: visible, known, byFaction, fuel, joins } = this;
    visible.length = 0;
    collectShownBuildings(state, this.playerFaction, known, byFaction, fogHidden);
    // From all of them, because a wall just off the screen still joins one on it.
    this.joins.fill(known, state.map);
    const { centre, zoom, viewport } = camera;
    const halfWidth = viewport.width / 2 / zoom;
    const halfHeight = viewport.height / 2 / zoom;
    for (const building of known) {
      const { width, height } = VALUES.buildings[building.type].size;
      const margin = buildingMargin(building.type);
      if (
        Math.abs(building.x + width / 2 - centre.x) <= halfWidth + margin &&
        Math.abs(building.y + height / 2 - centre.y) <= halfHeight + margin
      ) {
        visible.push(building);
      }
    }
    for (const faction of FACTIONS) {
      // With the fog, what is drawn of an enemy has the fuel it was last seen with.
      if (!fogHidden && faction !== this.playerFaction) continue;
      fuel[faction] = factionFuel(state, faction, byFaction[faction]);
    }
    // The fuel is needed all the same, for the reach of a tower or clinic off the screen.
    if (visible.length === 0) return;
    const level = levelFor(scale);
    const ratio = scale / level;
    const originX = (viewport.width / 2) * this.pixelRatio;
    const originY = (viewport.height / 2) * this.pixelRatio;
    const sprites = this.buildingSprites;

    context.globalAlpha = SHADOW_OPACITY;
    for (const building of visible) {
      const { type, faction } = building;
      const { width, height } = VALUES.buildings[type].size;
      const step = stepOf(state, building);
      const sprite = sprites.get(level, type, faction, step, 'full', 'shadow', joins.of(building));
      context.setTransform(
        ratio,
        0,
        0,
        ratio,
        (building.x + width / 2 - centre.x) * scale + originX,
        (building.y + height / 2 - centre.y) * scale + originY,
      );
      context.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    }
    context.globalAlpha = 1;
    for (const building of visible) {
      const { type, faction } = building;
      const step = stepOf(state, building);
      // A building that is rising does nothing, so it needs no fuel and shows none.
      const isRig = type === 'surveyRig' && 'health' in building;
      let look: FuelLook = 'full';
      if (isRig) look = rigLookOf(building);
      else if (type === 'headOffice') look = officeLookOf(shownHealthLeft(state, building));
      else if (step === BUILDING_STEPS && !artOnly)
        look = fuelLookOf(type, shownFuel(building, fuel[faction]));
      const { width, height } = VALUES.buildings[type].size;
      const x = (building.x + width / 2 - centre.x) * scale + originX;
      const y = (building.y + height / 2 - centre.y) * scale + originY;
      const sprite = sprites.get(level, type, faction, step, look, 'body', joins.of(building));
      context.setTransform(ratio, 0, 0, ratio, x, y);
      context.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
      if (isRig) {
        const angle = drillAngle(building, state.tick, alpha);
        const cos = Math.cos(angle) * ratio;
        const sin = Math.sin(angle) * ratio;
        context.setTransform(cos, sin, -sin, cos, x, y);
        const drill = sprites.get(level, type, faction, step, 'full', 'gun');
        context.drawImage(drill, -drill.width / 2, -drill.height / 2);
        continue;
      }
      if (step < BUILDING_STEPS) continue;
      if (type === 'capacitorBank') {
        context.setTransform(scale, 0, 0, scale, x, y);
        // The player doesn't know how full an enemy's is that they only remember.
        drawBankCharge(context, 'health' in building ? chargeShare(building) : 0);
        continue;
      }
      if (isWorkingType(type)) {
        const { id } = building;
        // What is only remembered of an enemy's stands still (AC-APP-005.12).
        const moves =
          motion &&
          (fogHidden ||
            faction === this.playerFaction ||
            isPlaceInSight(state, this.playerFaction, building));
        if (type === 'waterPump') {
          // Where it stands still, the water still has waves.
          const turn = moves ? motion.turn(type, faction, id, alpha) : BuildingMotion.still(id);
          context.setTransform(scale, 0, 0, scale, x, y);
          // As dim as the rest of the pump, which has been darkened under them.
          context.globalAlpha = 1 - FUEL_DIMMING[look];
          drawPumpWaves(context, turn);
        } else if (type === 'radar') {
          const turn = moves ? motion.turn(type, faction, id, alpha) : BuildingMotion.still(id);
          const angle = turn * Math.PI * 2;
          const top = y + DISH_Y * scale;
          this.drawTurning(type, faction, look, x, top, angle, DISH_SHADOW_OFFSET, scale);
        } else if (type === 'fuelRig') {
          const turn = moves ? motion.turn(type, faction, id, alpha) : BuildingMotion.still(id);
          const cos = Math.cos(turn * Math.PI * 2) * ratio;
          const sin = Math.sin(turn * Math.PI * 2) * ratio;
          context.setTransform(cos, sin, -sin, cos, x, y + RIG_DRILL_Y * scale);
          const drill = sprites.get(level, type, faction, step, 'full', 'gun');
          context.drawImage(drill, -drill.width / 2, -drill.height / 2);
        } else if (moves) {
          const turn = motion.turn(type, faction, id, alpha);
          const light = sprites.get(level, type, faction, step, 'full', 'light');
          context.setTransform(ratio, 0, 0, ratio, x + lightX(turn) * scale, y + LIGHT_Y * scale);
          context.globalAlpha = lightOpacity(turn);
          context.drawImage(light, -light.width / 2, -light.height / 2);
        }
        context.globalAlpha = 1;
        continue;
      }
      if (type !== 'gunTurret') continue;
      const angle = aim.angle(building.id, alpha);
      this.drawTurning(type, faction, look, x, y, angle, GUN_SHADOW_OFFSET, scale);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  /**
   * Draws the part of a finished building that turns on its own, round a point in device pixels:
   * the gun of a turret or the dish of a radar. Its shadow falls on the building itself, so it
   * can't be drawn with the other shadows.
   */
  private drawTurning(
    type: BuildingType,
    faction: Faction,
    look: FuelLook,
    x: number,
    y: number,
    angle: number,
    shadowOffset: { readonly x: number; readonly y: number },
    scale: number,
  ): void {
    const { context, buildingSprites: sprites } = this;
    const level = levelFor(scale);
    const cos = (Math.cos(angle) * scale) / level;
    const sin = (Math.sin(angle) * scale) / level;
    const shadow = sprites.get(level, type, faction, BUILDING_STEPS, 'full', 'gunShadow');
    context.globalAlpha = SHADOW_OPACITY;
    context.setTransform(
      cos,
      sin,
      -sin,
      cos,
      x + shadowOffset.x * scale,
      y + shadowOffset.y * scale,
    );
    context.drawImage(shadow, -shadow.width / 2, -shadow.height / 2);
    context.globalAlpha = 1;
    context.setTransform(cos, sin, -sin, cos, x, y);
    const part = sprites.get(level, type, faction, BUILDING_STEPS, look, 'gun');
    context.drawImage(part, -part.width / 2, -part.height / 2);
  }

  /**
   * Draws the health of the selected buildings. That of an enemy's shows only while it is in
   * sight, because how it is now would tell what the player can't know.
   */
  private drawBuildingHealth({ state, selected, camera, fogHidden }: FrameInput): void {
    const { withHealth } = this;
    withHealth.length = 0;
    if (selected.size === 0) return;
    for (const building of state.buildings) {
      if (!selected.has(building.id)) continue;
      if (fogHidden || canSee(state, this.playerFaction, building)) withHealth.push(building);
    }
    drawBuildingHealthBars(this.context, state, withHealth, selected, camera, this.pixelRatio);
  }

  /** Draws the mark of an enemy over each of its buildings on screen, upright. */
  private drawBuildingMarks({ camera }: FrameInput, scale: number): void {
    const { context, visibleBuildings: visible } = this;
    if (visible.length === 0) return;
    const { centre, viewport } = camera;
    const level = levelFor(scale);
    const ratio = scale / level;
    const originX = (viewport.width / 2) * this.pixelRatio;
    const originY = (viewport.height / 2) * this.pixelRatio;
    for (const building of visible) {
      if (building.faction === this.playerFaction) continue;
      const { width } = VALUES.buildings[building.type].size;
      const mark = this.buildingSprites.get(
        level,
        building.type,
        building.faction,
        BUILDING_STEPS,
        'full',
        'mark',
      );
      context.setTransform(
        ratio,
        0,
        0,
        ratio,
        (building.x + width / 2 - centre.x) * scale + originX,
        (building.y - BUILDING_MARK_GAP - centre.y) * scale + originY,
      );
      context.drawImage(mark, -mark.width / 2, -mark.height / 2);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  /**
   * Draws the units on screen that the player sees, or all of them with the fog hidden, in
   * three passes, so that no shadow on the ground lies over a unit: shadows, then the other
   * layers, then the marks of enemies. Nothing is allocated for each unit, because this runs
   * in every frame.
   */
  private drawUnits(frame: FrameInput, scale: number): void {
    const { camera, state, alpha, motion, recoil, fogHidden } = frame;
    const { context, visible } = this;
    visible.length = 0;
    const { centre, zoom, viewport } = camera;
    const halfWidth = viewport.width / 2 / zoom;
    const halfHeight = viewport.height / 2 / zoom;
    const collect = (unit: Unit): void => {
      if (!fogHidden && !canSee(state, this.playerFaction, unit)) return;
      // A unit just off the screen still shows if its sprite or shadow reaches in.
      // Longer legs reach farther.
      const margin = UNIT_MARGIN[unit.type] + mutatedMargin(mutationBits(unit));
      const x = blend(unit.prevX, unit.x, alpha);
      const y = blend(unit.prevY, unit.y, alpha);
      if (
        Math.abs(x - centre.x) <= halfWidth + margin &&
        Math.abs(y - centre.y) <= halfHeight + margin
      ) {
        visible.push(unit);
      }
    };
    for (const unit of state.units) collect(unit);
    // Those that are only there to be seen look like any others.
    for (const unit of state.bystanders) collect(unit);
    if (visible.length === 0) return;

    // The sprites are drawn at a level and scaled by what is left of the zoom.
    const level = levelFor(scale);
    const ratio = scale / level;
    const originX = (viewport.width / 2) * this.pixelRatio;
    const originY = (viewport.height / 2) * this.pixelRatio;
    /** Draws one layer of a part, at its fixed offset on the screen. */
    const place = (
      unit: Unit,
      part: 'gear' | 'hull' | 'gun' | 'turret',
      layer: SpriteLayer,
      x: number,
      y: number,
    ): void => {
      const angle =
        part === 'turret' || part === 'gun'
          ? blendAngle(unit.prevTurretAngle, unit.turretAngle, alpha)
          : blendAngle(unit.prevHullAngle, unit.hullAngle, alpha);
      const soldiers = isSquad(unit.type) ? soldiersShown(state, unit) : 0;
      // How far a slab has stood up, which its hull has a frame for.
      const rise = riseStep(unit, state.tick);
      const isRising = unit.type === 'slab' && rise < RISE_STEPS;
      const deployed = deployStep(unit, state.tick);
      const mutations = mutationBits(unit);
      const sprite =
        part === 'gear'
          ? this.sprites.get(
              level,
              GEAR_TYPE[unit.type],
              // It has only neutral colours, so all factions share one.
              'blue',
              soldiers,
              part,
              layer,
              isRising
                ? risingLegs(rise)
                : deployed > 0
                  ? mechFrame(deployed, part, layer)
                  : gearFrame(unit.type, motion.distance(unit.id, alpha), motion.moved(unit.id)),
              gearBits(mutations),
            )
          : this.sprites.get(
              level,
              unit.type,
              unit.faction,
              soldiers,
              part,
              layer,
              part === 'hull' ? hullFrame(state, unit, layer) : mechFrame(deployed, part, layer),
              mutations,
            );
      // The shadow and the light have fixed directions on the screen, so only the
      // sprite turns, and its place is moved by an offset that does not.
      const offset = LAYER_OFFSET[layer][part];
      // What stands up is farther from its shadow.
      const lift = layer === 'shadow' ? 1 + rise / RISE_STEPS : 1;
      const cos = Math.cos(angle) * ratio;
      const sin = Math.sin(angle) * ratio;
      // Along its angle, a gun that has just fired is back, and the body of an animal that has
      // just attacked is forward, over its legs. A calm slab is a boulder, which doesn't move.
      let along = 0;
      if (part === 'gun') {
        along = -recoilBack(unit.type, recoil.ageOf(unit.id));
      } else if (part === 'hull' && !isCalm(unit)) {
        along = lungeForward(unit.type, recoil.ageOf(unit.id));
      }
      // In device pixels.
      along *= ART_SCALE[unit.type] * scale;
      context.setTransform(
        cos,
        sin,
        -sin,
        cos,
        x + offset.x * lift * scale + Math.cos(angle) * along,
        y + offset.y * lift * scale + Math.sin(angle) * along,
      );
      context.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    };

    context.globalAlpha = SHADOW_OPACITY;
    for (const unit of visible) {
      const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * scale + originX;
      const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * scale + originY;
      place(unit, 'hull', 'shadow', x, y);
    }
    context.globalAlpha = 1;
    const glow = frame.lessMotion ? 0 : bedPulse(state.tick, alpha);
    // A part is finished before the next one, so that a turret covers its hull's light.
    for (const unit of visible) {
      const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * scale + originX;
      const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * scale + originY;
      place(unit, 'gear', 'shade', x, y);
      for (const part of unitParts(unit)) {
        if (part === 'gun') {
          // These fall on the hull, so they can't be drawn with the shadows on the ground.
          // That of the turret is drawn here too, so that it doesn't lie over the gun.
          context.globalAlpha = SHADOW_OPACITY;
          place(unit, 'gun', 'shadow', x, y);
          place(unit, 'turret', 'shadow', x, y);
          context.globalAlpha = 1;
          // It has no shade and no top.
          place(unit, 'gun', 'body', x, y);
          continue;
        }
        place(unit, part, 'shade', x, y);
        place(unit, part, 'body', x, y);
        if (glow > 0 && isBedPulsing(unit)) {
          context.globalAlpha = glow;
          place(unit, part, 'glow', x, y);
          context.globalAlpha = 1;
        }
        place(unit, part, 'top', x, y);
      }
    }

    for (const unit of visible) {
      if (frame.artOnly) break;
      // A calm slab passes for a boulder (AC-WLD-003.2), and workers are nobody's enemy.
      if (unit.faction === this.playerFaction || isLeftInPeace(unit)) continue;
      const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * scale + originX;
      const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * scale + originY;
      const mark = this.sprites.get(level, unit.type, unit.faction, 0, 'mark', 'body');
      // Upright, whichever way the unit faces.
      context.setTransform(ratio, 0, 0, ratio, x, y - MARK_HEIGHT[unit.type] * scale);
      context.drawImage(mark, -mark.width / 2, -mark.height / 2);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  }
}
