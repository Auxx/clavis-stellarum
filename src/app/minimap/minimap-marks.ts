import type { Building } from '../../game/buildings/building';
import type { Ruin } from '../../game/buildings/ruins';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { canSee, isPlaceRevealed } from '../../game/vision';
import { INTERFACE_INK, MINIMAP_INK } from '../render/palette';
import { collectShownBuildings, type ShownBuilding } from '../render/remembered-buildings';

/** Sizes in CSS pixels. No mark is less than 4 wide (AC-RAD-002.3), and its dark edge comes on top. */
const LEAST_RADIUS = 2;
const LEAST_BUILDING = 4.5;
const EDGE = 1;
const CROSS_WIDTH = 1.5;
/** The radius of a unit's mark, in tiles. */
const UNIT_RADIUS = 0.75;
/** The radius of a goal's mark, against that of a unit. */
const GOAL_RADIUS = 1.6;
/** The dark middle of an enemy's building against its shorter side, and of workers' mark. */
const HOLE = 0.36;
/** The outline of a ruin. */
const RUIN_LINE = 1.5;

/**
 * What stands and moves on the minimap, in a shape for each kind, so that nothing depends on
 * colour alone (AC-RAD-002.3): the player's units are circles, enemy units triangles, buildings
 * squares, those of enemies with a dark middle, animals crosses, and goals diamonds. Workers who are
 * with Shinsei are nobody's enemy: circles with a dark middle. It shows what
 * the renderer does: units in sight, and enemy buildings as last seen (AC-RAD-002.2).
 */
export class MinimapMarks {
  /** Reused every time. */
  private readonly known: ShownBuilding[] = [];
  private readonly byFaction: Record<Faction, Building[]> = { blue: [], red: [], green: [] };

  constructor(private readonly player: Faction) {}

  /** Draws the marks, with `scale` CSS pixels for a tile. Leaves the transform changed. */
  draw(
    context: CanvasRenderingContext2D,
    state: MissionState,
    scale: number,
    pixelRatio: number,
    fogHidden = false,
  ): void {
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const { known, player } = this;
    // Under the buildings: a head office that the player hasn't seen fall is still remembered there.
    for (const ruin of state.ruins) {
      if (fogHidden || isPlaceRevealed(state, player, ruin)) drawRuin(context, ruin, scale);
    }
    collectShownBuildings(state, player, known, this.byFaction, fogHidden);
    for (const building of known) drawBuilding(context, building, scale, player);

    const radius = Math.max(LEAST_RADIUS, scale * UNIT_RADIUS);
    // The player's own come last, over the others.
    for (const unit of state.units) this.drawOther(context, state, unit, scale, radius, fogHidden);
    for (const unit of state.bystanders) {
      this.drawOther(context, state, unit, scale, radius, fogHidden);
    }
    for (const unit of state.units) this.drawOwn(context, unit, scale, radius);
    for (const unit of state.bystanders) this.drawOwn(context, unit, scale, radius);

    for (const { done, place, otherPlaces } of state.story?.goals ?? []) {
      if (done || !place) continue;
      drawGoal(context, place.x * scale, place.y * scale, radius * GOAL_RADIUS);
      for (const { x, y } of otherPlaces) {
        drawGoal(context, x * scale, y * scale, radius * GOAL_RADIUS);
      }
    }
  }

  private drawOwn(
    context: CanvasRenderingContext2D,
    { faction, x, y }: Unit,
    scale: number,
    radius: number,
  ): void {
    if (faction !== this.player) return;
    context.beginPath();
    context.arc(x * scale, y * scale, radius, 0, Math.PI * 2);
    fillWithEdge(context, MINIMAP_INK.units[faction]);
  }

  private drawOther(
    context: CanvasRenderingContext2D,
    state: MissionState,
    unit: Unit,
    scale: number,
    radius: number,
    fogHidden: boolean,
  ): void {
    const { faction } = unit;
    if (faction === this.player || (!fogHidden && !canSee(state, this.player, unit))) return;
    // A calm slab passes for a boulder (AC-WLD-003.2). Calm nippers are plain to see on the map.
    if (unit.grazing?.mood === 'calm') return;
    const x = unit.x * scale;
    const y = unit.y * scale;
    context.beginPath();
    if (faction === 'wildlife') {
      context.moveTo(x - radius, y - radius);
      context.lineTo(x + radius, y + radius);
      context.moveTo(x + radius, y - radius);
      context.lineTo(x - radius, y + radius);
      context.strokeStyle = MINIMAP_INK.edge;
      context.lineWidth = CROSS_WIDTH + 2 * EDGE;
      context.stroke();
      context.strokeStyle = MINIMAP_INK.units.wildlife;
      context.lineWidth = CROSS_WIDTH;
      context.stroke();
      return;
    }
    if (unit.workers) {
      context.arc(x, y, radius, 0, Math.PI * 2);
      fillWithEdge(context, MINIMAP_INK.units[faction]);
      context.beginPath();
      context.arc(x, y, radius * HOLE, 0, Math.PI * 2);
      context.fillStyle = MINIMAP_INK.edge;
      context.fill();
      return;
    }
    context.moveTo(x - radius * 1.3, y - radius);
    context.lineTo(x + radius * 1.3, y - radius);
    context.lineTo(x, y + radius * 1.3);
    context.closePath();
    fillWithEdge(context, MINIMAP_INK.units[faction]);
  }
}

function drawBuilding(
  context: CanvasRenderingContext2D,
  { type, faction, x, y }: ShownBuilding,
  scale: number,
  player: Faction,
): void {
  const { size } = VALUES.buildings[type];
  const width = Math.max(size.width * scale, LEAST_BUILDING);
  const height = Math.max(size.height * scale, LEAST_BUILDING);
  const left = (x + size.width / 2) * scale - width / 2;
  const top = (y + size.height / 2) * scale - height / 2;
  context.fillStyle = MINIMAP_INK.edge;
  context.fillRect(left - EDGE, top - EDGE, width + 2 * EDGE, height + 2 * EDGE);
  context.fillStyle = MINIMAP_INK.buildings[faction];
  context.fillRect(left, top, width, height);
  if (faction === player) return;
  const hole = Math.min(width, height) * HOLE;
  context.fillStyle = MINIMAP_INK.edge;
  context.fillRect(left + (width - hole) / 2, top + (height - hole) / 2, hole, hole);
}

/** A ruin is a square as its building was, but only its outline, with nothing of its owner's colour. */
function drawRuin(context: CanvasRenderingContext2D, { type, x, y }: Ruin, scale: number): void {
  const { width, height } = VALUES.buildings[type].size;
  // Inside the edge that its building had, so that nothing shows round one that is only remembered.
  const size = Math.max(Math.max(width, height) * scale, LEAST_BUILDING) - RUIN_LINE;
  const left = (x + width / 2) * scale - size / 2;
  const top = (y + height / 2) * scale - size / 2;
  context.strokeStyle = MINIMAP_INK.edge;
  context.lineWidth = RUIN_LINE + 2 * EDGE;
  context.strokeRect(left, top, size, size);
  context.strokeStyle = MINIMAP_INK.ruin;
  context.lineWidth = RUIN_LINE;
  context.strokeRect(left, top, size, size);
}

function drawGoal(context: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  context.beginPath();
  context.moveTo(x, y - radius);
  context.lineTo(x + radius, y);
  context.lineTo(x, y + radius);
  context.lineTo(x - radius, y);
  context.closePath();
  fillWithEdge(context, INTERFACE_INK.goal);
}

/** Fills the path over a dark line along it, half of which is then outside. */
function fillWithEdge(context: CanvasRenderingContext2D, ink: string): void {
  context.strokeStyle = MINIMAP_INK.edge;
  context.lineWidth = 2 * EDGE;
  context.stroke();
  context.fillStyle = ink;
  context.fill();
}
