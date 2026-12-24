import { devCityFor } from './dev-city';

describe('the development page of the city', () => {
  it('is only there when the address asks for it', () => {
    for (const search of ['?city', '?city=500000', '?city=nonsense']) {
      expect(devCityFor(search), search).toBeDefined();
    }
    for (const search of ['', '?scenario=combat']) {
      expect(devCityFor(search), search).toBeUndefined();
    }
  });
});
