import { guides } from './guides.mjs'
import { pages } from './pages.mjs'

const brand = 'https://syncoop.org'
const repo = 'https://github.com/syncoop/syncoop'
const path = slug => '/fr/' + (slug ? slug + '/' : '')
const anchor = (slug, text) => `<a href="${path(slug)}">${text}</a>`
const subjects = {
  copro: ['Copropriété', 'Résidence des Lilas', ['lots', 'calls', 'papers']],
  sci: ['SCI', 'SCI du Rhin', ['rentals', 'operations', 'results']],
  location: ['Location en nom propre', 'Locations de Chloé', ['lease', 'seasonal', 'furnished']]
}
const tours = {
  copro: {
    overview: 'Vous reprenez un syndic bénévole ou préparez la prochaine AG ? Commencez par vérifier les lots et les soldes, puis passez du budget aux appels de fonds et aux décisions à soumettre au vote.',
    visit: 'Dans cette résidence de trois lots, retrouvez l’appel de provisions de 2 000 € puis consultez la facture d’eau dans les documents. Ouvrez ensuite l’assemblée générale et son onglet de pièces justificatives.'
  },
  sci: {
    overview: 'Retrouvez les parts des associés et les biens de la société. À partir de chaque bail, suivez les échéances et les règlements, puis contrôlez les opérations qui alimentent les comptes de la SCI.',
    visit: 'Identifiez les deux associés sur le tableau de bord. Ouvrez les baux de la boutique et de l’appartement pour comparer les loyers et les charges. Dans les documents, retrouvez le justificatif de plomberie de la boutique.'
  },
  location: {
    overview: 'Comparez le suivi d’une maison louée nue, d’un appartement meublé et d’un studio de vacances. Les fiches détaillent les échéances des baux, les versements des plateformes et le résultat des locations meublées.',
    visit: 'Comparez le forfait de charges du deux-pièces aux provisions de la maison. Dans les locations saisonnières, retrouvez les 14 nuitées de juin et vérifiez comment la commission ramène le versement à 953 €.'
  }
}
const labels = {
  dashboard: 'Tableau de bord',
  accounting: 'Comptabilité',
  meeting: 'Ordre du jour de l’assemblée générale',
  rentals: 'Baux et échéances',
  seasonal: 'Revenus par logement et par plateforme',
  visits: 'Inspection de la toiture',
  lots: 'Lots, propriétaires et tantièmes',
  documents: 'Classement des factures',
  calls: 'Quotes-parts des lots sur l’appel de fonds',
  expenses: 'Dépenses de la copropriété',
  papers: 'Sélection des justificatifs de l’assemblée',
  results: 'Comptes annuels de la SCI',
  operations: 'Journal des opérations de la SCI',
  lease: 'Bail du deux-pièces meublé',
  furnished: 'Comparaison du micro-BIC et du régime réel',
  assets: 'Immobilisations et amortissements',
  payouts: 'Détail des versements saisonniers'
}
function picture (name, lazy = false) {
  if (name === 'installation') {
    return `<figure><a href="/visuels/fr/installation.svg"><img src="/visuels/fr/installation.svg" width="960" height="664" alt="Caddy transmet les requêtes à l’API Node.js qui accède à MongoDB et au volume des documents."></a><figcaption>Architecture de Syncoop avec Docker Compose</figcaption></figure>`
  }
  const [type, screen] = name.split('-')
  if (!subjects[type] || !labels[screen]) throw new Error('Unknown screenshot: ' + name)
  const caption = labels[screen] + ' · ' + subjects[type][1]
  const src = '/visuels/fr/' + name + '.webp'
  const dimensions = name === 'location-payouts' ? 'width="1128" height="171"' : 'width="1440" height="970"'
  return `<figure><a href="${src}"><img ${dimensions} ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'} src="${src}" alt="${caption} dans Syncoop"></a><figcaption>${caption} · Données fictives</figcaption></figure>`
}
function walkthrough (guide) {
  const { title, intro, steps, screen, caption, table } = guide
  const rows = table ? `<div class="numbers"><table aria-label="${title}">
    <thead><tr>${table[0].map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${table.slice(1).map(([label, detail, total]) => `<tr><th scope="row">${label}</th><td>${detail}</td><td>${total}</td></tr>`).join('')}</tbody>
  </table></div>` : ''
  return `<section class="walkthrough">
    <small>Exemple pratique</small><h2>${title}</h2><p>${intro}</p>${rows}
    <div class="columns${screen === 'location-payouts' ? ' full-table' : ''}"><ol>${steps.map(([action, detail]) => `<li><h3>${action}</h3><p>${detail}</p></li>`).join('')}</ol>
    ${screen ? `<div>${picture(screen, true)}<p class="reading">${caption}</p></div>` : `<div class="focus">
      <h3>Où sont conservées les données ?</h3>
      <dl><dt><code>database</code></dt><dd>Base MongoDB des dossiers et des écritures.</dd>
      <dt><code>uploads</code></dt><dd>Documents et justificatifs déposés dans Syncoop.</dd>
      <dt><code>backups</code></dt><dd>Archives quotidiennes. Le paramètre BACKUP_PATH permet de choisir un autre emplacement.</dd></dl>
    </div>`}</div>
  </section>`
}

function layout (slug, title, lead, image, body) {
  const url = brand + path(slug)
  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Syncoop</title><meta name="description" content="${lead}">
<link rel="canonical" href="${url}"><link rel="icon" href="/favicon.ico">
<meta property="og:type" content="website"><meta property="og:url" content="${url}">
<meta property="og:title" content="${title} | Syncoop"><meta property="og:description" content="${lead}">
<meta property="og:image" content="${brand}/visuels/fr/${image === 'installation' ? 'installation.svg' : image + '.webp'}">
<link rel="stylesheet" href="/visuels/fr/site.css">
</head><body><div id="app"><div class="fr-content">${body}</div></div></body></html>`
}
const demoPath = type => '/demo/' + (type === 'copro' ? 'copropriete' : type)
const examplePath = (type, enabled) => enabled ? demoPath(type) : '/fr/demonstration/#' + type

function demo (type, enabled) {
  const [name, example, screens] = subjects[type]
  return `<section id="${type}"><small>${example}</small><h2>${name}</h2><p>${tours[type].visit}</p>
  ${enabled ? '<a class="cta" href="' + demoPath(type) + '">Ouvrir en lecture seule</a>' : ''}
  <div class="grid">${screens.map(screen => picture(type + '-' + screen, true)).join('')}</div></section>`
}
export function generate (enabled = false) {
  const files = new Map()
  const urls = []
  function add (slug, ...args) {
    urls.push(brand + path(slug))
    files.set(path(slug).slice(1) + 'index.html', layout(slug, ...args))
  }
  const links = pages.map(([slug, title]) => anchor(slug, title))
  const title = 'Gestion immobilière libre pour les copropriétés, SCI et bailleurs'
  const lead = 'Choisissez votre activité pour découvrir les comptes, les assemblées et les locations dans Syncoop, en ligne ou sur votre serveur.'
  add('', title, lead, 'copro-dashboard', `<h1>${title}</h1><p class="lead">${lead}</p>
  ${enabled ? `<a class="cta" href="${demoPath('copro')}">Essayer sans inscription</a>` : ''}
  <div class="grid">${Object.entries(subjects).map(([type, [name]]) => `<article>${picture(type + '-dashboard')}<h2>${name}</h2><p>${tours[type].overview}</p>
  <a class="cta" href="${examplePath(type, enabled)}">${enabled ? 'Essayer' : 'Voir l’exemple'} · ${name}</a>
  ${pages.map((p, i) => p[3].startsWith(type) ? links[i] : '').join('')}</article>`).join('')}</div>
  <h2>Installer Syncoop</h2>${links.at(-1)}`)
  const intro = enabled ? 'Explorez les écrans de Syncoop en lecture seule avec des données fictives. Votre visite dure deux heures et ne nécessite aucun compte.' : 'Découvrez trois exemples fictifs et cliquez sur les captures pour voir les écrans en détail.'
  add('demonstration', 'Démonstration de Syncoop sans inscription', intro, 'location-dashboard',
    `<h1>${enabled ? 'Essayer sans inscription' : 'Voir les exemples'}</h1><p class="lead">${intro}</p>
    <p>Pour gérer vos propres biens, <a href="/register">créez votre espace</a>.</p>
    <nav>${Object.entries(subjects).map(([key, [name]]) => `<a href="#${key}">${name}</a>`).join('')}</nav>
    ${Object.keys(subjects).map(type => demo(type, enabled)).join('')}`)
  for (const [slug, title, lead, image, heading, example, question, answer] of pages) {
    const type = image.split('-')[0]
    const install = slug === 'auto-hebergement'
    const related = pages.map((p, i) => p[0] !== slug && (install || p[3].startsWith(type)) ? links[i] : '').join('')
    add(slug, title, lead, image, `<div class="hero"><div><small>${install ? 'Logiciel libre' : subjects[type][0]}</small><h1>${title}</h1>
    <p class="lead">${lead}</p>${install ? '<a class="cta" href="' + repo + '#readme">Guide d’installation</a>' : '<a class="cta" href="' + examplePath(type, enabled) + '">' + (enabled ? 'Essayer sans inscription' : 'Voir les exemples') + '</a>'}
    </div>${picture(image)}</div>
    ${walkthrough(guides[slug])}
    <article class="focus"><h2>${heading}</h2><p>${example}</p></article>
    <section class="questions"><h2>Questions fréquentes</h2>
    ${[[question, answer], guides[slug].faq].map(([q, a]) => `<article><h3>${q}</h3><p>${a}</p></article>`).join('')}</section>
    <aside><h2>À découvrir aussi</h2>${anchor('', 'Toutes les fonctionnalités de Syncoop')}${related}</aside>`)
  }
  files.set('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.map(url => '<url><loc>' + url + '</loc></url>').join('') + '</urlset>')
  files.set('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + brand + '/sitemap.xml\n')
  return files
}
