import { readTemplate, render } from './templates.js';

/**
 * Agendas ready to complete, for the French condominiums. The majorities are the ones of the law of July 10th, 1965: `simple` is the article 24,
 * `absolute` the article 25, `double` the article 26. Sources: service-public.gouv.fr (F2137, F2619, F2608, F2610, F34026, F38886) and anil.org.
 * What the manager has to write is between brackets, see TO_COMPLETE: an assembly cannot be published with it.
 */
const TO_COMPLETE = /\[À compléter[^\]]*\]/;
const patterns = new Map();

// Keep readable placeholders in the agenda, including for older clients and drafts.
function item(majority, key, values = {}) {
  const { title, body } = readTemplate('assembly/fr/' + key);
  const keys = [];
  const description = render(body, values, (name, hint) => {
    keys.push(name);
    return '[À compléter : ' + hint + ']';
  });
  if (keys.length) patterns.set(description, keys);
  return { level: 0, label: render(title, values), description, majority };
}

export const getVariableKeys = description => patterns.get(description);
const info = (key, values) => item('none', key, values);
const group = (heading, ...items) => [heading, ...items.map(entry => ({ ...entry, level: 1 }))];

const bureau = group(info('bureau'),
  item('simple', 'president'),
  item('simple', 'scrutateurs'),
  item('simple', 'secretaire'));

const accounts = [
  item('simple', 'comptes'),
  item('simple', 'quitus')
];
const budget = item('simple', 'budget');
const fund = item('absolute', 'fonds-travaux');
const council = item('absolute', 'conseil-syndical');
const syndic = item('absolute', 'syndic');
const volunteer = item('absolute', 'syndic-benevole');
const thresholds = [
  item('absolute', 'consultation'),
  item('absolute', 'concurrence')
];
const report = info('rapport');
const questions = info('questions');

/** Works with their contract, their financing and the fees of who follows them. All have the majority of the works. */
const works = (majority, label, subject) => group(info('travaux', { label }),
  item(majority, 'realisation', { subject }),
  item(majority, 'entreprise'),
  item(majority, 'maitrise-oeuvre'),
  item(majority, 'honoraires-travaux'),
  item(majority, 'financement'));

const templates = {
  ordinary: {
    'fr-annual': [...bureau, report, ...accounts, budget, fund, syndic, council, ...thresholds, questions],
    'fr-volunteer': [...bureau, ...accounts, budget, fund, volunteer, questions],
    // The council then elects the syndic among its members
    'fr-cooperative': [
      ...bureau, report, ...accounts, budget, fund,
      info('election-cooperative'),
      council,
      item('simple', 'controleur'),
      questions
    ],
    // Housing, more than 15 years old
    'fr-old': [
      ...bureau, report, ...accounts, budget,
      ...group(info('diagnostics'),
        item('simple', 'dpe'),
        item('simple', 'projet-plan'),
        item('absolute', 'adoption-plan')),
      fund, syndic, council, questions
    ],
    'fr-first': [
      ...bureau,
      info('presentation'),
      item('absolute', 'syndic-provisoire'),
      item('absolute', 'autre-syndic'),
      council, budget, ...thresholds, questions
    ]
  },
  extraordinary: {
    'fr-video': [...bureau,
      item('simple', 'participation-distance')
    ],
    'fr-works': [...bureau, ...works('simple', 'Travaux d\'entretien et de conservation', 'les travaux nécessaires à la conservation de l\'immeuble')],
    'fr-energy': [
      ...bureau,
      info('renovation'),
      ...works('absolute', 'Travaux d\'économies d\'énergie', 'les travaux d\'économies d\'énergie'),
      item('absolute', 'emprunt'),
      item('absolute', 'aides')
    ],
    'fr-urgent': [
      ...bureau,
      info('urgence'),
      item('simple', 'ratification'),
      item('simple', 'financement-urgence')
    ],
    'fr-syndic': [
      ...bureau,
      item('absolute', 'revocation'),
      syndic,
      info('passation')
    ],
    'fr-cooperative-start': [
      ...bureau,
      item('absolute', 'adoption-cooperative'),
      council,
      item('simple', 'controleur')
    ],
    'fr-rules': [
      ...bureau,
      item('simple', 'conformite'),
      item('double', 'usage-commun'),
      item('simple', 'publication')
    ],
    'fr-tourism': [
      ...bureau,
      info('interdiction-conditions'),
      item('double', 'tourisme'),
      item('simple', 'publication')
    ],
    'fr-sale': [
      ...bureau,
      item('double', 'vente'),
      item('double', 'division'),
      item('double', 'pouvoir')
    ],
    'fr-private-works': [
      ...bureau,
      item('absolute', 'travaux-privatifs')
    ],
    'fr-charging': [
      ...bureau,
      item('simple', 'etude-electrique'),
      item('absolute', 'recharge'),
      item('simple', 'convention')
    ],
    'fr-lawsuit': [
      ...bureau,
      item('simple', 'justice'),
      item('simple', 'avocat')
    ]
  }
};

export const variableNames = new Set([...patterns.values()].flat());

/** Names of the templates of a region: [{ id, type }]. The website has their titles. */
export function getTemplates(region) {
  return region === 'fr' ? Object.entries(templates).flatMap(([type, list]) => Object.keys(list).map((id) => ({ id, type }))) : [];
}

/** Items of a template, or undefined. */
export function getAgenda(region, type, id) {
  const list = region === 'fr' && Object.hasOwn(templates, type) ? templates[type] : {};
  return Object.hasOwn(list, id) ? list[id].map((entry) => ({ ...entry, state: 'opened' })) : undefined;
}

/** The first item which is not complete, and used. */
export const findIncomplete = (agenda) => agenda.find(({ state, description }) => state === 'opened' && TO_COMPLETE.test(description));
