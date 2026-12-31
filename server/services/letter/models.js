import { readTemplate, render } from '../templates.js';

// Keep the existing editable syntax for saved letters, the API and custom templates.
const placeholders = { nom: '{nom}', name: '{name}', entite: '{entite}', entity: '{entity}', lieu: '{lieu}', place: '{place}', date: '{date}' };
function letters(language) {
  return ['free', 'works', 'access', 'cut', 'noise', 'insurance', 'welcome'].map(key => {
    const { title, body } = readTemplate('letters/' + language + '/' + key);
    return { key, subject: render(title, placeholders), text: render(body, placeholders) };
  });
}

export const models = { fr: letters('fr'), en: letters('en') };
