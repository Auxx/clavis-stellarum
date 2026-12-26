import type { MiniGame } from '../../../game/campaign/visit';
import { VALUES } from '../../../game/values';
import type { Texts } from '../../i18n/texts';

/** What winning a mini game gives, with its amount, as a sentence (AC-HUB-008.3). */
export function boostOf(game: MiniGame, texts: Texts): string {
  const amount = texts.percent(VALUES.bonuses[game] - 1);
  return texts.text(`hub.game.${game}.boost`, { amount });
}
