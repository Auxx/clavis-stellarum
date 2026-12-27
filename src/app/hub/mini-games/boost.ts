import type { Boost, MiniGame } from '../../../game/campaign/visit';
import { VALUES } from '../../../game/values';
import type { Texts } from '../../i18n/texts';

/** How much a boost adds, in percent. */
export function boostAmountOf(boost: Boost, texts: Texts): string {
  return texts.percent(VALUES.bonuses[boost] - 1);
}

/** What winning a mini game gives, with the amount of this boost, as a sentence (AC-HUB-008.3). */
export function boostOf(game: MiniGame, boost: Boost, texts: Texts): string {
  return texts.text(`hub.game.${game}.boost`, { amount: boostAmountOf(boost, texts) });
}
