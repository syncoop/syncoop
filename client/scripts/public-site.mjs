import { pages } from './pages.mjs'

const brand = 'https://syncoop.org'
const repo = 'https://github.com/syncoop/syncoop'
const path = slug => '/fr/' + (slug ? slug + '/' : '')
const anchor = (slug, text) => `<a href="${path(slug)}">${text}</a>`
const subjects = {
  copro: ['Copropriété', 'Résidence des Lilas', ['dashboard', 'accounting', 'meeting']],
  sci: ['SCI', 'SCI du Rhin', ['dashboard', 'accounting', 'rentals']],
  location: ['Location en nom propre', 'Locations de Chloé', ['dashboard', 'rentals', 'seasonal']]
}
const labels = { dashboard: 'Tableau de bord', accounting: 'Comptabilité', meeting: 'Assemblée générale', rentals: 'Baux', seasonal: 'Séjours' }
function picture (name, lazy = false) {
  const [type, screen] = name.split('-')
  const caption = labels[screen] + ' · ' + subjects[type][1]
  const src = '/visuels/fr/' + name + '.webp'
  return `<figure><a href="${src}"><img width="1440" height="970" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'} src="${src}" alt="${caption} dans Syncoop"></a><figcaption>${caption} · Données fictives</figcaption></figure>`
}
function layout (slug, title, lead, image, body, interactive = false) {
  const url = brand + path(slug)
  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Syncoop</title><meta name="description" content="${lead}">
<link rel="canonical" href="${url}"><link rel="icon" href="/favicon.ico">
<meta property="og:type" content="website"><meta property="og:url" content="${url}">
<meta property="og:title" content="${title} | Syncoop"><meta property="og:description" content="${lead}">
<meta property="og:image" content="${brand}/visuels/fr/${image}.webp">
<link rel="stylesheet" href="/visuels/fr/site.css">
${interactive ? '<script defer src="/visuels/fr/essai.js"></script>' : ''}
</head><body><header><nav><a class="brand" href="/fr/"><img src="/icon-192.png" width="36" height="36" alt="">Syncoop</a>
<a href="/fr/demonstration/">Démonstration</a><a href="/login">Connexion</a></nav></header>
<main>${body}</main>
<footer><nav>${anchor('', 'Toutes les fonctionnalités')}<a href="${repo}">Code source</a><a href="/legal">Mentions légales</a></nav></footer></body></html>`
}
const trials = {
  copro: ['Répartir un appel de fonds', 'Montant à appeler (€)', 4800, 'Tantièmes du lot sur 1 000', 125, 'Quote-part du lot', '600,00 €'],
  sci: ['Répartir un résultat au prorata des parts', 'Résultat à répartir (€)', 12000, 'Parts détenues sur 100', 35, 'Quote-part de l’associé', '4 200,00 €'],
  location: ['Rapprocher un versement de plateforme', 'Recette brute (€)', 1000, 'Commission (€)', 47, 'Versement attendu hors autres retenues', '953,00 €']
}
function demo (type) {
  const [name, example, screens] = subjects[type]
  const [action, a, x, b, y, result, initial] = trials[type]
  return `<section id="${type}"><small>${example}</small><h2>${name}</h2>
  <div class="exercise"><h3>${action}</h3><div class="inputs">
  <label>${a}<input required type="number" step="0.01" min="0" value="${x}"></label>
  <label>${b}<input required type="number" step="${type === 'location' ? '0.01' : '1'}" min="0" value="${y}" ${type === 'location' ? '' : 'max="' + (type === 'sci' ? 100 : 1000) + '"'}></label>
  <div>${result}<output>${initial}</output></div></div></div>
  <div class="grid">${screens.map(screen => picture(type + '-' + screen, true)).join('')}</div></section>`
}
export function generate () {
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
  <a class="cta" href="/fr/demonstration/">Essayer sans inscription</a>
  <div class="grid">${Object.entries(subjects).map(([type, [name]]) => `<article>${picture(type + '-dashboard')}<h2>${name}</h2>
  ${pages.map((p, i) => p[3].startsWith(type) && i !== 9 ? links[i] : '').join('')}</article>`).join('')}</div>
  <h2>Comparer les solutions</h2><nav>${anchor('comparatifs/diacamma', 'Syncoop et Diacamma Syndic')}${anchor('comparatifs/mitoyen', 'Syncoop et Mitoyen')}</nav><h2>Installer Syncoop</h2>${links.at(-1)}`)
  const intro = 'Testez trois calculs sur des exemples fictifs et agrandissez les captures de l’application. Les valeurs modifiées restent dans cet onglet.'
  add('demonstration', 'Démonstration de Syncoop sans inscription', intro, 'location-dashboard',
    `<h1>Essayer sans inscription</h1><p class="lead">${intro}</p>
    <p>Ces simulations simplifiées ne modifient pas les captures. Pour utiliser l’application complète, <a href="/register">créez votre espace</a>.</p>
    <nav>${Object.entries(subjects).map(([key, [name]]) => `<a href="#${key}">${name}</a>`).join('')}</nav>
    ${Object.keys(subjects).map(demo).join('')}`, true)
  for (const [slug, title, lead, image, heading, example, question, answer] of pages) {
    const type = image.split('-')[0]
    const install = slug === 'auto-hebergement'
    const related = pages.map((p, i) => p[0] !== slug && (install || p[3].startsWith(type)) ? links[i] : '').join('')
    add(slug, title, lead, image, `<div class="hero"><div><small>${install ? 'Logiciel libre' : subjects[type][0]}</small><h1>${title}</h1>
    <p class="lead">${lead}</p>${install ? '<a class="cta" href="' + repo + '#readme">Guide d’installation</a>' : '<a class="cta" href="/fr/demonstration/#' + type + '">Essayer sans inscription</a>'}
    </div>${picture(image)}</div><div class="columns"><article><h2>${heading}</h2><p>${example}</p></article>
    <article><h2>${question}</h2><p>${answer}</p></article></div>
    <aside><h2>À découvrir aussi</h2>${related}</aside>`)
  }
  const comparisons = [
    ['diacamma', 'Diacamma Syndic', 'Diacamma Syndic documente une installation locale sur ordinateur, la ventilation des dépenses et le suivi des comptes individuels.', 'https://www.diacamma.org/', 'la reprise des soldes et les rapports de clôture', 'copro-accounting'],
    ['mitoyen', 'Mitoyen', 'Mitoyen cible les syndics bénévoles et coopératifs de petites copropriétés. Le projet propose notamment un calendrier d’AG et une projection du fonds de travaux sur dix ans.', 'https://github.com/valrqr/mitoyen', 'le coût prévisionnel des travaux par lot et la préparation des votes', 'copro-meeting']
  ]
  for (const [slug, name, summary, url, test, image] of comparisons) {
    const title = 'Syncoop ou ' + name + ' pour votre copropriété ?'
    const description = 'Comparez Syncoop et ' + name + ' en partant de votre immeuble, de vos comptes et de la prochaine assemblée générale.'
    add('comparatifs/' + slug, title, description, image,
      `<h1>${title}</h1><p class="lead">${description}</p><div class="columns"><article><h2>${name}</h2><p>${summary}</p>
      <a href="${url}">Consulter la présentation de ${name}</a></article>
      <article><h2>Syncoop</h2><p>Syncoop associe comptabilité de copropriété, votes en séance et gestion des documents. Vous pouvez aussi gérer une SCI ou vos locations dans des dossiers séparés.</p>
      ${links[3]}</article></div><div class="columns"><article><h2>Un essai sur les mêmes données</h2>
      <p>Pour départager les deux outils, vérifiez ${test}. Utilisez les mêmes tantièmes, devis et soldes fictifs. Notez les ressaisies nécessaires et les documents obtenus.</p>
      <p>Comparaison de l’équipe Syncoop à partir des présentations publiques, sans test comparatif indépendant.</p>
      ${anchor('demonstration', 'Voir les exemples de Syncoop')}</article>${picture(image)}</div>`)
  }
  files.set('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.map(url => '<url><loc>' + url + '</loc></url>').join('') + '</urlset>')
  files.set('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + brand + '/sitemap.xml\n')
  return files
}
