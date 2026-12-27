import { devPageFor } from './dev-pages';
import { DevMissionChoice } from './hub/dev-mission-choice';
import { DevMinimap } from './minimap/dev-minimap';
import { DevConversations } from './story/dev-conversations';

describe('the development pages', () => {
  it('are chosen by the address', () => {
    expect(devPageFor('?conversation=arrivalFee')).toBe(DevConversations);
    expect(devPageFor('?minimap=collateral')).toBe(DevMinimap);
    expect(devPageFor('?minimap=stress')).toBe(DevMinimap);
    expect(devPageFor('?choice')).toBe(DevMissionChoice);
    for (const search of ['', '?test', '?minimap=', '?minimap=nowhere', '?minimap=toString']) {
      expect(devPageFor(search), search).toBeUndefined();
    }
  });
});
