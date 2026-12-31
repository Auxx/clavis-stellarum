import { isFiringWeapon, shellOf } from '../../game/combat/weapons';
import type { MissionEvent, ShotFired } from '../../game/events';
import type { Faction, Side } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { type BuildingType, type Size, VALUES } from '../../game/values';
import { isPlaceInSight, isTileInSight } from '../../game/vision';
import { type Camera, startZoom } from '../render/camera';
import type { SoundName } from './sound-list';
import type { Sounds } from './sounds';
import { UNIT_KIND } from './unit-kind';
import { WEAPON_SOUND } from './weapon-sound';

/** How far to a side a sound comes from at the edge of the screen (AC-SND-003.2). */
const MOST_PAN = 0.6;

/** Where something is heard. The position is that of its middle, in tiles. */
interface Place {
  x: number;
  y: number;
  /** Whose it is. The player always sees their own. Left out for a place on the ground. */
  faction?: Side;
  /** For a building, which is heard if any part of it is seen. */
  buildingType?: BuildingType;
}

/** Heard once in a tick, however many shields it happens to, as after an overcharge (AC-SND-001.7). */
const ONCE: ReadonlySet<SoundName> = new Set(['shieldDown', 'shieldUp']);

const POINT: Size = { width: 0, height: 0 };

/**
 * Turns what happens in a mission into sounds (REQ-SND-003). Of what happens at a place, only what the
 * player sees at that moment is heard, so that sound never tells of an enemy that is hidden. The fall of a
 * head office is heard everywhere, because it ends the fight for the whole city (AC-SND-001.8).
 */
export class BattleSounds {
  private lastTick = 0;
  /** Those of `ONCE` that have been heard in this tick. */
  private readonly heard = new Set<SoundName>();

  constructor(
    private readonly sounds: Pick<Sounds, 'play'>,
    private readonly player: Faction,
  ) {}

  /**
   * Call after every tick, because the mission only holds the events of the last one. The camera is
   * that of the frame that was drawn last, and nothing is heard before there is one.
   */
  record(state: MissionState, camera: Camera | undefined, fogHidden = false): void {
    // Once the mission is over, its ticks change nothing, and nothing begins again.
    if (!camera || state.tick === this.lastTick) return;
    this.lastTick = state.tick;
    this.heard.clear();
    // Everywhere, because it is no place on the map.
    if (state.flare?.startTick === state.tick) {
      this.sounds.play(state.flare.strength === 'great' ? 'greatFlare' : 'flare');
    }
    for (const event of state.events) this.hear(event, state, camera, fogHidden);
  }

  private hear(event: MissionEvent, state: MissionState, camera: Camera, fogHidden: boolean): void {
    const playAt = (name: SoundName, place: Place) => {
      if (!fogHidden && !this.sees(state, place)) return;
      this.playOnScreen(name, place, camera);
    };
    switch (event.type) {
      case 'fired': {
        const { weapon, faction, fromX, fromY } = event;
        playAt(WEAPON_SOUND[weapon], { x: fromX, y: fromY, faction });
        // A bite is a sound of its own, and a shell hits later.
        const hits = isFiringWeapon(weapon) && !shellOf(weapon);
        // A shield that stopped it is heard instead.
        const target = hits && !isShielded(state, event.targetId) && targetOf(state, event);
        if (target) playAt('hit', target);
        break;
      }
      case 'shellLanded':
        // Also where it hits nothing.
        playAt('shell', { x: event.x, y: event.y });
        break;
      case 'destroyed':
        if (event.kind === 'building') {
          // Everywhere, because the whole city gives up with it (AC-SND-001.8).
          if (event.buildingType === 'headOffice') this.sounds.play('headOfficeLost');
          else if (!hasExploded(state, event.id)) playAt('buildingLost', event);
        } else if (isMachine(event.unitType)) playAt('unitLost', event);
        break;
      case 'exploded':
        playAt('bankExploded', { ...event, buildingType: 'capacitorBank' });
        break;
      case 'surgeBegan':
        // Everywhere, like a flare, because it counts for all of the player's camps.
        if (event.faction === this.player) this.sounds.play(event.kind);
        break;
      case 'mechDeploys':
        playAt('mechDeploy', event);
        break;
      case 'shieldHit':
      case 'shieldDown':
      case 'shieldUp':
        playAt(event.type, event);
        break;
      case 'workersWentOver':
        // Always the player's: they win a group or lose it. One that is lost doesn't see for them any more.
        playAt('workersJoin', { ...event, faction: this.player });
        break;
      case 'drainingBegan':
        playAt('fuelRig', { ...event, buildingType: 'fuelRig' });
        break;
      case 'constructionBegan':
        if (event.faction === this.player) playAt('construction', event);
        break;
      case 'deployed':
        if (event.faction === this.player) {
          playAt('deploy', { ...event, buildingType: 'campCentre' });
        }
        break;
    }
  }

  private sees(state: MissionState, { x, y, faction, buildingType }: Place): boolean {
    if (faction === this.player) return true;
    if (!buildingType) return isTileInSight(state, this.player, Math.floor(x), Math.floor(y));
    const { width, height } = VALUES.buildings[buildingType].size;
    const corner = { type: buildingType, x: x - width / 2, y: y - height / 2 };
    return isPlaceInSight(state, this.player, corner);
  }

  /** Plays it from where it is on the screen, or not at all if it is beyond its edges. */
  private playOnScreen(name: SoundName, { x, y, buildingType }: Place, camera: Camera): void {
    const { centre, zoom, viewport } = camera;
    const size = buildingType ? VALUES.buildings[buildingType].size : POINT;
    const halfWidth = viewport.width / 2;
    const halfHeight = viewport.height / 2;
    // In CSS pixels from the middle of the screen.
    const right = (x - centre.x) * zoom;
    const down = (y - centre.y) * zoom;
    const reachX = (size.width / 2) * zoom;
    const reachY = (size.height / 2) * zoom;
    if (Math.abs(right) > halfWidth + reachX || down > halfHeight + reachY) return;
    // The bar at the top covers the map.
    if (down < (viewport.top ?? 0) - halfHeight - reachY) return;
    if (ONCE.has(name)) {
      if (this.heard.has(name)) return;
      this.heard.add(name);
    }
    const side = Math.min(Math.max(right / halfWidth, -1), 1);
    // The root, because a whole map on a phone would otherwise be all but silent.
    const volume = Math.sqrt(Math.min(zoom / startZoom(viewport), 1));
    this.sounds.play(name, { pan: side * MOST_PAN, volume });
  }
}

/** Vehicles and robots, whose hits and end are heard. Infantry and animals are silent (AC-SND-001.3). */
function isMachine(type: keyof typeof UNIT_KIND): boolean {
  return UNIT_KIND[type] === 'vehicle' || UNIT_KIND[type] === 'robot';
}

/** Whether a building that is gone was a bank that exploded, which is heard instead of its end. */
function hasExploded({ events }: MissionState, id: number): boolean {
  return events.some((event) => event.type === 'exploded' && event.id === id);
}

/** Whether a shield stopped a hit on a unit in this tick, or a part of one. */
function isShielded({ events }: MissionState, id: number): boolean {
  return events.some((event) => event.type === 'shieldHit' && event.targetId === id);
}

/**
 * Where a shot hit something that sounds. Nothing if that is gone in the same tick, because its
 * end is heard instead.
 */
function targetOf(state: MissionState, { targetId, toX, toY }: ShotFired): Place | undefined {
  const place = { x: toX, y: toY };
  for (const { id, type, faction } of state.units) {
    if (id === targetId) return isMachine(type) ? { ...place, faction } : undefined;
  }
  for (const { id, type, faction } of state.buildings) {
    if (id === targetId) return { ...place, faction, buildingType: type };
  }
  return undefined;
}
