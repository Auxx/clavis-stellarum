import type { MiniGame } from '../../../game/campaign/visit';
import { VALUES } from '../../../game/values';
import type { Texts } from '../../i18n/texts';

/** How much a boost adds, in percent. */
export function boostAmountOf(game: MiniGame, texts: Texts): string {
  return texts.percent(VALUES.bonuses[game] - 1);
}

/** What winning a mini game gives, with its amount, as a sentence (AC-HUB-008.3). */
export function boostOf(game: MiniGame, texts: Texts): string {
  return texts.text(`hub.game.${game}.boost`, { amount: boostAmountOf(game, texts) });
}
