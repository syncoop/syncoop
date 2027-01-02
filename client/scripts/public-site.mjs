import { guides } from './guides.mjs'
import { pages } from './pages.mjs'
import { fr } from '../src/plugins/home.js'
import help from '../src/plugins/help.js'

const brand = 'https://syncoop.org'
const repo = 'https://github.com/syncoop/syncoop'
const path = slug => '/fr/' + (slug ? slug + '/' : '')
const anchor = (slug, text) => `<a href="${path(slug)}">${text}</a>`
const subjects = {
  copro: ['Copropriété', 'Résidence des Lilas', ['lots', 'calls', 'papers']],
  sci: ['SCI', 'SCI du Rhin', ['rentals', 'operations', 'results']],
  location: ['Location en nom propre', 'Locations de Chloé', ['lease', 'seasonal', 'furnished']],
  mandataire: ['Mandataire immobilier', 'Lou Martin', ['applications', 'messages', 'sale']],
  agence: ['Agence immobilière', 'Agence des Tilleuls', ['applications', 'messages', 'mandate', 'sale', 'inbox']]
}
const tours = {
  mandataire: {
    overview: 'Retrouvez les recherches, les visites et les offres de votre portefeuille. Suivez une mise en location et une vente avec Lou Martin.',
    visit: 'Lou accompagne Tom pour louer une maison. Dans « Recherche acquéreur », ouvrez le suivi commercial d’Inès puis « Vente et offre » pour retrouver sa proposition.',
    steps: {
      sale: 'Inès recherche au moins 60 m² à Strasbourg pour 285 000 € maximum. Le trois-pièces de 68 m² correspond à ses critères. Après la visite, elle propose 268 000 € pour ce bien affiché à 275 000 €.',
      applications: 'La maison est proposée à 1 100 € par mois. Lou retrouve la candidature de Tom et prépare la visite du 12 juin à 14 h 30.',
      messages: 'Lou confirme le rendez-vous à Chloé. Le message reste consultable dans le portail de la propriétaire.'
    }
  },
  agence: {
    overview: 'Confiez chaque portefeuille à votre équipe. Explorez la location, la transaction et les échanges clients. Une agence peut aussi activer le syndic et publier une vitrine à ses couleurs.',
    visit: 'Partez du mandat G-104, retrouvez les échanges avec Chloé et consultez la demande reçue depuis la vitrine. Dans « Vente et offre », ouvrez le suivi commercial du trois-pièces.',
    steps: {
      sale: 'Inès recherche au moins 60 m² à Strasbourg pour 285 000 € maximum. Le trois-pièces de 68 m² correspond à ses critères. Après la visite, elle propose 268 000 € pour ce bien affiché à 275 000 €.',
      inbox: 'Inès demande une seconde visite. Retrouvez sa demande et la réponse de l’agence dans l’onglet Vitrine. La démo ne transmet aucun e-mail.',
      applications: 'Tom Petit souhaite louer la maison avec jardin proposée à 1 100 € par mois. Sa candidature est au stade « Visite ». Dans l’agenda, Lou retrouve le rendez-vous du 12 juin à 14 h 30. Si la candidature est acceptée, elle peut préparer le bail avec le bien, le loyer et les coordonnées déjà renseignés.',
      messages: 'Le plombier a réparé la fuite le 8 juin. Dans la messagerie du dossier, Lou confirme la fin de l’intervention à Chloé. La propriétaire invitée peut répondre depuis son portail et y télécharger son compte rendu de gestion.',
      mandate: 'Sur les 950 € encaissés, 100 € correspondent aux charges. Les honoraires de 7 % portent sur les 850 € de loyer, soit 59,50 €. Après les 120 € de plomberie, il reste 770,50 € pour Chloé. La somme est réservée. L’agence confirmera le reversement après vérification du virement sur son relevé bancaire.'
    }
  },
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
  applications: 'De la candidature à la visite',
  messages: 'Échanges avec la propriétaire',
  sale: 'Une offre pour le trois-pièces',
  inbox: 'De la vitrine à la boîte de réception',
  mandate: 'Détail du reversement pour le mandat G-104',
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
  const panelHeight = { 'location-payouts': 171, 'mandataire-applications': 509, 'mandataire-messages': 497, 'agence-applications': 509, 'agence-messages': 497, 'agence-mandate': 777 }[name]
  const dimensions = panelHeight ? `width="1128" height="${panelHeight}"` : 'width="1440" height="970"'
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

const navigation = '<nav aria-label="Syncoop"><a href="/">Syncoop</a><a href="/fr/">Fonctionnalités et démonstrations</a><a href="/help">Aide</a><a href="/about">À propos</a></nav>'
function layout (slug, title, lead, image, body, landing = false) {
  const url = brand + (landing ? slug : path(slug))
  const structured = { '@context': 'https://schema.org', '@type': slug === '/' ? 'WebSite' : 'WebPage', name: slug === '/' ? 'Syncoop' : title, description: lead, url, inLanguage: 'fr' }
  if (slug === '/') structured.about = { '@type': 'SoftwareApplication', name: 'Syncoop', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url, license: brand + '/license' }
  const article = landing ? `<main class="fr-content">${navigation}${body}</main>` : `<div class="fr-content">${body}</div>`
  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Syncoop</title><meta name="description" content="${lead}">
<link rel="canonical" href="${url}"><link rel="icon" href="/favicon.ico">
<meta property="og:type" content="website"><meta property="og:url" content="${url}">
<meta property="og:title" content="${title} | Syncoop"><meta property="og:description" content="${lead}">
<meta property="og:image" content="${brand}/visuels/fr/${image === 'installation' ? 'installation.svg' : image + '.webp'}">
<link rel="stylesheet" href="/visuels/fr/site.css">
<script type="application/ld+json">${JSON.stringify(structured).replaceAll('<', '\\u003c')}</script>
</head><body>${landing ? '' : '<noscript>' + navigation + '</noscript>'}<div id="app">${article}</div></body></html>`
}

// Use the same French copy as Vue. Never read a session or make an API call at build time.
function landingPages () {
  const { home, about } = fr
  const cards = items => Object.values(items).map(({ title, text }) => `<article><h3>${title}</h3><p>${text}</p></article>`).join('')
  const profiles = Object.entries({ condo: 'copro', sci: 'sci', owner: 'location', agent: 'mandataire', agency: 'agence' }).map(([key, anchor]) => {
    const { title, text, features } = home[key]
    return `<article><h2><a href="/fr/#${anchor}">${title}</a></h2><p>${text}</p><ul>${features.map(feature => '<li>' + feature + '</li>').join('')}</ul></article>`
  }).join('')
  const name = about.name
  return [
    ['/', 'Logiciel libre de gestion immobilière pour copropriétés, SCI, bailleurs, mandataires et agences', home.catchMsg,
      `<h1>${home.title}</h1><p class="lead">${home.catchMsg}</p><a class="cta" href="/fr/">${home.explore}</a>
       <div class="grid profiles">${profiles}</div><h2>${home.both_title}</h2><div class="grid">${cards(home.both)}</div>
       <p>${home.optional}</p><h2>${home.values_title}</h2><div class="grid profiles">${cards(home.values)}</div>
       <h2>${home.start_title}</h2><p>${home.start_text}</p><a href="/register">${home.action_button}</a> · <a href="/login">${home.login_button}</a>`],
    ['/tarifs', 'Tarifs Syncoop · Auto-hébergement gratuit et offres SaaS', 'Comparez l’auto-hébergement gratuit et les offres hébergées Premium et Pro.',
      `<h1>Tarifs</h1><h2>Auto-hébergement gratuit</h2><p>Sur votre serveur, toutes les fonctionnalités Syncoop, y compris Premium et Pro, sont gratuites. L’hébergement et les prestataires externes restent à votre charge.</p>
       <h2>Syncoop hébergé · SaaS</h2><p>Selon les offres activées, Premium couvre une structure et Pro couvre les copropriétés et SCI d’une organisation sur une facture unique.</p>
       <p>Le tarif dépend des options proposées par l’exploitant. Il peut inclure les structures, les lots, les biens sous mandat de gestion, les personnes et les collaborateurs, ainsi que les activités de syndic, de gestion locative et de mise en location.</p>
       <p>Activez JavaScript pour calculer une estimation avec les tarifs en vigueur. Le prix définitif est calculé à la commande.</p><a href="/fr/">Découvrir les fonctionnalités</a>`],
    ['/about', 'À propos de Syncoop', about.text,
      `<h1>Syncoop</h1><p>${about.text}</p><p>${about.license} <a href="${repo}">Code source</a></p><p>${about.limits}</p>
       <h2>${name.title}</h2><em>${name.word}</em><ol><li>${name.faint}</li><li>${name.letters}</li><li>${name.saint}</li></ol><p>Syncoop ${name.cure}</p>`],
    ['/help', 'Aide à la gestion immobilière', fr.help.intro,
      `<h1>Aide Syncoop</h1><p>${fr.help.intro}</p><h2>${help.fr.help.questions}</h2>${cards(help.fr.help.topics)}`]
  ]
}
const demoPath = type => '/demo/' + (type === 'copro' ? 'copropriete' : type)
const examplePath = (type, enabled) => enabled ? demoPath(type) : '/fr/#' + type

function gallery (type) {
  const [name, example, screens] = subjects[type]
  const { visit, steps } = tours[type]
  return `<section id="${type}"><small>${example}</small><h2>${name}</h2><p>${visit}</p>
  <div class="${steps ? 'tour-steps' : 'grid'}">${screens.map(screen => {
    const image = picture(type + '-' + screen, true)
    return steps ? `<article class="hero"><div><h3>${labels[screen]}</h3><p>${steps[screen]}</p></div>${image}</article>` : image
  }).join('')}</div></section>`
}
export function generate (enabled = false) {
  const files = new Map()
  const urls = []
  for (const [url, title, lead, body] of landingPages()) {
    urls.push(brand + url)
    files.set(url === '/' ? 'index.html' : url.slice(1) + '.html', layout(url, title, lead, 'copro-dashboard', body, true))
  }
  function add (slug, ...args) {
    urls.push(brand + path(slug))
    files.set(path(slug).slice(1) + 'index.html', layout(slug, ...args))
  }
  const links = pages.map(([slug, title]) => anchor(slug, title))
  const title = 'Gestion immobilière libre pour les copropriétés, SCI, bailleurs, mandataires et agences'
  const lead = 'Explorez cinq parcours sur des données fictives. Suivez un budget de copropriété, les comptes d’une SCI, un bail, une offre d’achat ou un mandat de gestion.'
  add('', title, lead, 'copro-dashboard', `<h1>${title}</h1><p class="lead">${lead}</p>
  ${enabled ? '<p>Essayez Syncoop sans inscription pendant deux heures, en lecture seule sur des données fictives.</p>' : ''}
  <nav>${Object.entries(subjects).map(([key, [name]]) => `<a href="#${key}">${name}</a>`).join('')}</nav>
  <div class="grid profiles">${Object.entries(subjects).map(([type, [name]]) => `<article>${picture(type + '-dashboard')}<h2>${name}</h2><p>${tours[type].overview}</p>
  <a class="cta" href="${examplePath(type, enabled)}">${enabled ? 'Essayer' : 'Voir l’exemple'} · ${name}</a>
  ${pages.map((p, i) => p[3].startsWith(type) ? links[i] : '').join('')}</article>`).join('')}</div>
  ${Object.keys(subjects).map(gallery).join('')}
  <h2>Adapter Syncoop à votre activité</h2>
  <div class="grid"><article><h3>Votre vitrine</h3><p>Une agence peut publier une sélection de biens à vendre ou à louer sur son propre domaine. Les visiteurs peuvent contacter l’équipe, réserver une visite locative ou confirmer une alerte par e-mail.</p></article>
  <article><h3>Vos outils</h3><p>Selon les modules activés, connectez un CRM, diffusez vos annonces ou utilisez un assistant IA via MCP. Les services tiers peuvent nécessiter un contrat et des identifiants.</p></article>
  <article><h3>Votre hébergement</h3><p>Installez le logiciel libre sur votre serveur ou choisissez une offre hébergée. Les démonstrations restent en lecture seule et ne sollicitent aucun partenaire.</p></article></div>
  <p>Pour gérer vos propres biens, <a href="/register">créez votre espace</a>.</p>
  <h2>Installer Syncoop</h2>${links.at(-1)}`)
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
