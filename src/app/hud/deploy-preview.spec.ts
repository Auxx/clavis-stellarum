import { TestBed } from '@angular/core/testing';
import { placeBuilding } from '../../game/buildings/building';
import { missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { DeployBar, deployPreviewOf } from './deploy-preview';

const OPEN = ['B'.padEnd(40, '.'), ...Array<string>(38).fill('.'.repeat(40)), '.'.repeat(39) + 'R'];

describe('deployPreviewOf', () => {
  function setUp(x: number, y: number) {
    const state = missionOn(...OPEN);
    const camp = createUnit(state, 'mobileCamp', 'blue', x, y);
    return { state, camp };
  }

  it('shows the 3 × 3 tiles and the area 8 tiles round them (AC-BLD-001.1)', () => {
    const { state, camp } = setUp(20.5, 20.5);
    const preview = deployPreviewOf(state, camp.id);
    expect(preview?.fits).toBe(true);
    expect(preview?.overlay.tiles).toHaveLength(9);
    expect(preview?.overlay.tiles.every(({ allowed }) => allowed)).toBe(true);
    expect(preview?.overlay.tiles[0]).toEqual({ x: 19, y: 19, allowed: true });
    expect(preview?.overlay.area).toEqual({ x: 11, y: 11, width: 19, height: 19 });
  });

  it('marks the tiles that are in the way (AC-BLD-001.2)', () => {
    const { state, camp } = setUp(20.5, 20.5);
    placeBuilding(state, 'gunTurret', 'red', 21, 19, { finished: false });
    const preview = deployPreviewOf(state, camp.id);
    expect(preview?.fits).toBe(false);
    expect(preview?.overlay.tiles.filter(({ allowed }) => !allowed)).toEqual([
      { x: 21, y: 19, allowed: false },
    ]);
  });

  it('marks tiles off the map, and keeps the area on it', () => {
    const { state, camp } = setUp(0.5, 0.5);
    const preview = deployPreviewOf(state, camp.id);
    expect(preview?.fits).toBe(false);
    expect(preview?.overlay.tiles.filter(({ allowed }) => !allowed)).toHaveLength(5);
    expect(preview?.overlay.area).toEqual({ x: 0, y: 0, width: 10, height: 10 });
  });

  it('is nothing for a unit that is gone or no camp', () => {
    const { state } = setUp(20.5, 20.5);
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 5.5);
    expect(deployPreviewOf(state, tank.id)).toBeUndefined();
    expect(deployPreviewOf(state, 999)).toBeUndefined();
  });
});

describe('DeployBar', () => {
  function open(stage: 'none' | 'available' | 'previewing', fits = true) {
    const fixture = TestBed.createComponent(DeployBar);
    fixture.componentRef.setInput('stage', stage);
    fixture.componentRef.setInput('fits', fits);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="deploy-${name}"]`);
    const pressed: string[] = [];
    fixture.componentInstance.start.subscribe(() => pressed.push('start'));
    fixture.componentInstance.confirm.subscribe(() => pressed.push('confirm'));
    fixture.componentInstance.dismiss.subscribe(() => pressed.push('cancel'));
    return { fixture, button, pressed };
  }

  it('has no button with no mobile camp selected', () => {
    const { button } = open('none');
    for (const name of ['start', 'confirm', 'cancel']) expect(button(name)).toBeNull();
  });

  it('has a deploy button for a selected mobile camp (AC-BLD-001.1)', () => {
    const { button, pressed } = open('available');
    expect(button('start')?.getAttribute('aria-label')).toBe('Deploy camp');
    expect(button('confirm')).toBeNull();
    expect(button('cancel')).toBeNull();
    button('start')?.click();
    expect(pressed).toEqual(['start']);
  });

  it('has confirm and cancel buttons while previewing, and no deploy button', () => {
    const { button, pressed } = open('previewing');
    expect(button('start')).toBeNull();
    expect(button('confirm')?.disabled).toBe(false);
    button('confirm')?.click();
    button('cancel')?.click();
    expect(pressed).toEqual(['confirm', 'cancel']);
  });

  it("can't confirm where the camp centre doesn't fit, but can cancel (AC-BLD-001.2)", () => {
    const { button, pressed } = open('previewing', false);
    expect(button('confirm')?.disabled).toBe(true);
    button('confirm')?.click();
    button('cancel')?.click();
    expect(pressed).toEqual(['cancel']);
  });

  it('changes with the stage', () => {
    const { fixture, button } = open('available');
    fixture.componentRef.setInput('stage', 'previewing');
    fixture.detectChanges();
    expect(button('start')).toBeNull();
    expect(button('confirm')).not.toBeNull();
    fixture.componentRef.setInput('stage', 'none');
    fixture.detectChanges();
    expect(button('confirm')).toBeNull();
  });
});
