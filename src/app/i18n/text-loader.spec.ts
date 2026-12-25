import interfaceText from '../../i18n/en/interface.json';
import story from '../../i18n/en/story.json';
import { TextLoader } from './text-loader';

describe('TextLoader', () => {
  it('returns the English text of the interface', async () => {
    expect(await new TextLoader().getTranslation('en')).toMatchObject(interfaceText);
  });

  it('returns what is said with a key for each line of a list', async () => {
    const texts = await new TextLoader().getTranslation('en');
    expect(texts['people']).toEqual(story.people);
    expect(texts['arrivalFee']).toMatchObject({
      name: 'Arrival fee',
      radio: { missionLost: { 0: story.arrivalFee.radio.missionLost[0] } },
    });
  });

  it('has no name at the top of two files, where one would replace the other', () => {
    expect(Object.keys(story).filter((name) => name in interfaceText)).toEqual([]);
  });

  it.each(['pl', 'constructor'])("rejects a language that isn't there: %s", async (language) => {
    await expect(new TextLoader().getTranslation(language)).rejects.toThrow(language);
  });
});
