import type { Texts } from '../i18n/texts';

/**
 * What is painted in the city, looked up once before it is drawn, because a frame draws the
 * same words again and again.
 */
export interface CityText {
  readonly account: string;
  readonly owed: string;
  readonly closed: string;
  readonly airlock: string;
  readonly stores: string;
  readonly clinic: string;
  readonly workshop: string;
  readonly market: string;
  readonly beds: string;
  readonly loans: string;
  readonly air: string;
  readonly suits: string;
  readonly breatheEasy: string;
  readonly payMonthly: string;
  /** An amount of credits as written in the chosen language. */
  readonly amount: (credits: number) => string;
}

export function cityTextOf(texts: Texts): CityText {
  return {
    account: texts.text('city.account'),
    owed: texts.text('city.owed'),
    closed: texts.text('city.closed'),
    airlock: texts.text('city.airlock'),
    stores: texts.text('city.stores'),
    clinic: texts.text('city.clinic'),
    workshop: texts.text('city.workshop'),
    market: texts.text('city.market'),
    beds: texts.text('city.beds'),
    loans: texts.text('city.loans'),
    air: texts.text('city.air'),
    suits: texts.text('city.suits'),
    breatheEasy: texts.text('city.breatheEasy'),
    payMonthly: texts.text('city.payMonthly'),
    amount: (credits) => texts.number(credits),
  };
}
