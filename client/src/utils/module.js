/** Text of a private module: the same one for everybody, or one for each language. */
export const getText = (text, locale) => (text && typeof text === 'object' ? text[locale] || text.en || Object.values(text)[0] : text)
