import english from '../../i18n/en/interface.json';
import { TextLoader } from './text-loader';

describe('TextLoader', () => {
  it('returns the English text', async () => {
    expect(await new TextLoader().getTranslation('en')).toEqual(english);
  });

  it.each(['pl', 'constructor'])("rejects a language that isn't there: %s", async (language) => {
    await expect(new TextLoader().getTranslation(language)).rejects.toThrow(language);
  });
});
