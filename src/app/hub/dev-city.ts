import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  type Type,
} from '@angular/core';
import { CityView } from './city-view';

/** What the player owes after mission 1 in the prototype. */
const EXAMPLE_DEBT = 411_440;

/** The debt that the address asks for with `?city` or `?city=500000`. */
function debtOf(search: string): number | undefined {
  const asked = new URLSearchParams(search).get('city');
  if (asked === null) return undefined;
  return /^\d{1,9}$/.test(asked) ? Number(asked) : EXAMPLE_DEBT;
}

/**
 * A page for looking at the city until the hub shows it. Like the development scenarios, it is in
 * the development build and in previews of pull requests (D-10.5), and not in the production
 * build.
 */
@Component({
  selector: 'app-dev-city',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CityView],
  template: `<app-city-view [debt]="debt" />`,
  styles: `
    :host {
      display: block;
      height: 100%;
      overflow: auto hidden;
      touch-action: pan-x;
    }
  `,
})
class DevCity {
  protected readonly debt = debtOf(window.location.search) ?? EXAMPLE_DEBT;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      host.scrollLeft = (host.scrollWidth - host.clientWidth) / 2;
    });
  }
}

/** The page that takes the place of the app, if the address asks for it. */
export function devCityFor(search: string): Type<unknown> | undefined {
  return debtOf(search) === undefined ? undefined : DevCity;
}
