import interfaceText from '../../i18n/en/interface.json';
import story from '../../i18n/en/story.json';

/** All English text. No name at the top of one file is in the other too, which a test sees to. */
const english = { ...interfaceText, ...story };
export default english;
