import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import type { HubBuilding } from '../../game/campaign/visit';
import { Texts } from '../i18n/texts';
import { CityBrush } from './city-brush';
import { CITY_BUILDINGS, drawBuildingPicture } from './city-buildings';
import { cityTextOf } from './city-text';

/** A picture of a building of the city, finished or upgraded. As wide as there is room. */
@Component({
  selector: 'app-building-picture',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<canvas #canvas (contextrestored)="draw()"></canvas>`,
  styles: `
    :host {
      display: block;
      aspect-ratio: 2;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }

    @media (max-width: 35rem), (max-height: 30rem) {
      :host {
        aspect-ratio: 2.75;
      }
    }
  `,
})
export class BuildingPicture {
  readonly building = input.required<HubBuilding>();
  /** Whether to show it with what its upgrade adds. */
  readonly upgraded = input(false);

  private readonly texts = inject(Texts);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      // Also tells the first size. The font is there, because the city behind it needed it before.
      const resized = new ResizeObserver(() => this.draw());
      resized.observe(this.host);
      destroyRef.onDestroy(() => resized.disconnect());
    });
  }

  protected draw(): void {
    const building = CITY_BUILDINGS.find(({ id }) => id === this.building());
    const width = Math.round(this.host.clientWidth * window.devicePixelRatio);
    const height = Math.round(this.host.clientHeight * window.devicePixelRatio);
    if (!building || !width || !height) return;
    const canvas = this.canvas().nativeElement;
    // Also clears it.
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    const brush = new CityBrush(context);
    drawBuildingPicture(brush, building, this.upgraded(), cityTextOf(this.texts), width, height);
  }
}
