import en from '../locales/en.json' with { type: 'json' };
import fr from '../locales/fr.json' with { type: 'json' };

/** Texts of the documents and accounting entries, in the language of the user. */
export const getTexts = (user) => (user?.language === 'fr') ? fr : en;
