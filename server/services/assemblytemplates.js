/**
 * Agendas ready to complete, for the French condominiums. The majorities are the ones of the law of July 10th, 1965: `simple` is the article 24,
 * `absolute` the article 25, `double` the article 26. Sources: service-public.gouv.fr (F2137, F2619, F2608, F2610, F34026, F38886) and anil.org.
 * What the manager has to write is between brackets, see TO_COMPLETE: an assembly cannot be published with it.
 */
const TO_COMPLETE = /\[À compléter[^\]]*\]/;
const variable = (key, hint) => '{{' + key + '|' + hint + '}}';
const patterns = new Map();

// Keep readable placeholders in the agenda, including for older clients and drafts.
function compile(description) {
  const keys = [];
  const text = description.replace(/\{\{([\w.]+)\|([^}]+)\}\}/g, (_, key, hint) => {
    keys.push(key);
    return '[À compléter : ' + hint + ']';
  });
  if (keys.length) patterns.set(text, keys);
  return text;
}

export const getVariableKeys = description => patterns.get(description);

const item = (majority, label, description, level = 0) => ({ level, label, description: compile(description), majority });
const info = (label, description, level = 0) => item('none', label, description, level);
/** A title, then its points. The names chosen during the assembly are not to complete before it. */
const group = (label, description, ...items) => [info(label, description), ...items.map((entry) => ({ ...entry, level: 1 }))];

const bureau = group('Bureau de l\'assemblée', 'Désignation du bureau, parmi les copropriétaires présents pour le président et les scrutateurs. Chaque désignation fait l\'objet d\'un vote.',
  item('simple', 'Désignation du président de séance', 'L\'assemblée générale désigne le président de séance parmi les copropriétaires présents. Son nom est ajouté en mention pendant la séance.'),
  item('simple', 'Désignation du ou des scrutateurs', 'L\'assemblée générale désigne un ou plusieurs scrutateurs parmi les copropriétaires présents. Leurs noms sont ajoutés en mention pendant la séance.'),
  item('simple', 'Désignation du secrétaire de séance', 'Le syndic assure le secrétariat de la séance, sauf si l\'assemblée générale désigne une autre personne, dont le nom est ajouté en mention.'));

const accounts = [
  item('simple', 'Approbation des comptes', 'Après avoir pris connaissance des documents joints à la convocation, l\'assemblée générale approuve les comptes de l\'exercice clos le ' + variable('comptes.fin', 'date') + ', pour un total de charges de ' + variable('comptes.charges', 'montant') + ' €.'),
  item('simple', 'Quitus au syndic', 'L\'assemblée générale donne quitus au syndic pour sa gestion au titre de l\'exercice clos le ' + variable('comptes.fin', 'date') + '.')
];
const budget = item('simple', 'Budget prévisionnel', 'L\'assemblée générale approuve le budget prévisionnel de l\'exercice du ' + variable('budget.debut', 'date de début') + ' au ' + variable('budget.fin', 'date de fin') + ', pour un montant de ' + variable('budget.montant', 'montant') + ' €. Les provisions sont exigibles le premier jour de chaque trimestre.');
const fund = item('absolute', 'Cotisation annuelle au fonds de travaux', 'L\'assemblée générale fixe la cotisation annuelle au fonds de travaux à ' + variable('fonds.cotisation', 'montant') + ' €, appelée selon les mêmes modalités que les provisions du budget prévisionnel. Elle ne peut pas être inférieure à 5 % du budget prévisionnel, ni à 2,5 % du montant des travaux du plan pluriannuel lorsqu\'il est adopté.');
const council = item('absolute', 'Élection d\'un membre du conseil syndical', 'L\'assemblée générale élit membre du conseil syndical ' + variable('conseil.candidat', 'nom du candidat, ou « le candidat déclaré en séance » ; un point par candidat') + ', jusqu\'au ' + variable('conseil.fin', 'date, au plus trois ans') + '.');
const syndic = item('absolute', 'Désignation du syndic', 'L\'assemblée générale désigne comme syndic ' + variable('syndic.candidat', 'nom et adresse') + ', du ' + variable('syndic.debut', 'date de début') + ' au ' + variable('syndic.fin', 'date de fin, au plus trois ans') + ', et approuve son contrat joint à la convocation. Le forfait annuel de gestion courante est de ' + variable('syndic.ht', 'montant HT') + ' € HT, soit ' + variable('syndic.ttc', 'montant TTC') + ' € TTC.');
const volunteer = item('absolute', 'Désignation du syndic bénévole', 'L\'assemblée générale désigne comme syndic ' + variable('benevole.nom', 'nom') + ', copropriétaire, à titre non professionnel, du ' + variable('benevole.debut', 'date de début') + ' au ' + variable('benevole.fin', 'date de fin, au plus trois ans') + ', et approuve son contrat joint à la convocation. Ses frais lui sont remboursés sur justificatifs.');
const thresholds = [
  item('absolute', 'Consultation obligatoire du conseil syndical', 'L\'assemblée générale fixe à ' + variable('seuil.consultation', 'montant') + ' € le montant des marchés et des contrats à partir duquel le conseil syndical doit être consulté.'),
  item('absolute', 'Mise en concurrence obligatoire', 'L\'assemblée générale fixe à ' + variable('seuil.concurrence', 'montant') + ' € le montant des marchés et des contrats à partir duquel une mise en concurrence est obligatoire, avec au moins deux devis.')
];
const report = info('Compte rendu du conseil syndical', 'Le conseil syndical rend compte de sa mission et de l\'avis qu\'il a donné sur la gestion du syndic. Ce point n\'est pas soumis au vote.');
const questions = info('Questions diverses', 'Échanges sur la vie de l\'immeuble. Aucune décision ne peut être prise sur une question qui n\'est pas inscrite à l\'ordre du jour.');

/** Works with their contract, their financing and the fees of who follows them. All have the majority of the works. */
const works = (majority, label, subject) => group(label, 'Les devis, les conditions des contrats et l\'avis du conseil syndical sont joints à la convocation. Chaque point est voté séparément.',
  item(majority, 'Réalisation des travaux', 'L\'assemblée générale décide de réaliser ' + subject + ' : ' + variable('travaux.description', 'description des travaux') + ', pour un budget maximal de ' + variable('travaux.montant', 'montant') + ' € TTC.'),
  item(majority, 'Choix de l\'entreprise', 'L\'assemblée générale retient l\'offre de l\'entreprise ' + variable('devis.entreprise', 'nom ; créez un point par devis') + ', pour un montant de ' + variable('devis.ttc', 'montant') + ' € TTC, selon son devis du ' + variable('devis.date', 'date') + '.'),
  item(majority, 'Maîtrise d\'œuvre', 'L\'assemblée générale confie la maîtrise d\'œuvre des travaux à ' + variable('maitrise.nom', 'nom') + ', pour ' + variable('maitrise.honoraires', 'montant ou pourcentage') + '.'),
  item(majority, 'Honoraires du syndic sur les travaux', 'L\'assemblée générale fixe les honoraires du syndic pour le suivi des travaux à ' + variable('travaux.tauxSyndic', 'pourcentage') + ' % du montant hors taxes des travaux.'),
  item(majority, 'Financement et appels de fonds', 'L\'assemblée générale décide de financer les travaux par le fonds de travaux à hauteur de ' + variable('financement.fonds', 'montant') + ' €, et le solde par des appels de fonds exigibles aux dates suivantes : ' + variable('financement.echeances', 'dates et parts') + '. Les sommes sont réparties selon ' + variable('financement.cle', 'clé de répartition') + '.'));

const templates = {
  ordinary: {
    'fr-annual': [...bureau, report, ...accounts, budget, fund, syndic, council, ...thresholds, questions],
    'fr-volunteer': [...bureau, ...accounts, budget, fund, volunteer, questions],
    // The council then elects the syndic among its members
    'fr-cooperative': [
      ...bureau, report, ...accounts, budget, fund,
      info('Élection du syndic par le conseil syndical', 'Le syndicat est coopératif : l\'assemblée générale élit les membres du conseil syndical, qui élisent ensuite parmi eux le président, qui est aussi le syndic. Ce point n\'est pas soumis au vote.'),
      council,
      item('simple', 'Désignation du contrôleur des comptes', 'L\'assemblée générale désigne pour contrôler les comptes du syndicat ' + variable('controleur.nom', 'copropriétaire, expert-comptable ou commissaire aux comptes') + ', jusqu\'au ' + variable('controleur.fin', 'date, au plus trois ans') + '.'),
      questions
    ],
    // Housing, more than 15 years old
    'fr-old': [
      ...bureau, report, ...accounts, budget,
      ...group('Diagnostics et plan de travaux', 'Immeuble de plus de quinze ans à usage d\'habitation. Les projets et les devis sont joints à la convocation.',
        item('simple', 'Diagnostic de performance énergétique collectif', 'L\'assemblée générale confie le diagnostic de performance énergétique (DPE) de l\'immeuble à ' + variable('dpe.prestataire', 'nom') + ', pour ' + variable('dpe.ttc', 'montant') + ' € TTC.'),
        item('simple', 'Élaboration du projet de plan pluriannuel de travaux', 'L\'assemblée générale confie l\'élaboration du projet de plan pluriannuel de travaux à ' + variable('projetPlan.prestataire', 'nom') + ', pour ' + variable('projetPlan.ttc', 'montant') + ' € TTC.'),
        item('absolute', 'Adoption du plan pluriannuel de travaux', 'L\'assemblée générale adopte le projet de plan pluriannuel de travaux joint à la convocation, ' + variable('plan.selection', 'en totalité, ou la liste des travaux retenus') + ', selon son échéancier.')),
      fund, syndic, council, questions
    ],
    'fr-first': [
      ...bureau,
      info('Présentation de l\'immeuble et du syndicat', 'Remise des documents de l\'immeuble, état des réserves et suivi des garanties. Ce point n\'est pas soumis au vote.'),
      item('absolute', 'Maintien du syndic provisoire', 'Après mise en concurrence, l\'assemblée générale désigne comme syndic le syndic provisoire, ' + variable('provisoire.nom', 'nom') + ', du ' + variable('provisoire.debut', 'date de début') + ' au ' + variable('provisoire.fin', 'date de fin, au plus trois ans') + ', et approuve son contrat joint à la convocation. Le forfait annuel de gestion courante est de ' + variable('provisoire.ht', 'montant HT') + ' € HT, soit ' + variable('provisoire.ttc', 'montant TTC') + ' € TTC.'),
      item('absolute', 'Désignation d\'un autre syndic', 'Si le syndic provisoire n\'est pas maintenu, l\'assemblée générale désigne comme syndic ' + variable('autreSyndic.candidat', 'nom et adresse') + ', du ' + variable('autreSyndic.debut', 'date de début') + ' au ' + variable('autreSyndic.fin', 'date de fin, au plus trois ans') + ', et approuve son contrat joint à la convocation. Le forfait annuel de gestion courante est de ' + variable('autreSyndic.ht', 'montant HT') + ' € HT, soit ' + variable('autreSyndic.ttc', 'montant TTC') + ' € TTC.'),
      council, budget, ...thresholds, questions
    ]
  },
  extraordinary: {
    'fr-video': [...bureau,
      item('simple', 'Participation à distance aux prochaines assemblées', 'Après examen des devis joints à la convocation, l’assemblée générale retient ' + variable('visio.offre', 'prestataire, solution, coût et durée') + ' pour les prochaines réunions. Les participants sont identifiés par ' + variable('visio.identification', 'contrôles d’identité') + '. Le dispositif permet la transmission de la voix, le suivi continu et simultané des débats et le vote selon les modalités suivantes : ' + variable('visio.modalites', 'accès, expression des votes et assistance en cas d’incident') + '.')
    ],
    'fr-works': [...bureau, ...works('simple', 'Travaux d\'entretien et de conservation', 'les travaux nécessaires à la conservation de l\'immeuble')],
    'fr-energy': [
      ...bureau,
      info('Présentation du projet de rénovation énergétique', 'Présentation de l\'audit ou du diagnostic, des scénarios, du gain énergétique attendu et des aides possibles. Ce point n\'est pas soumis au vote.'),
      ...works('absolute', 'Travaux d\'économies d\'énergie', 'les travaux d\'économies d\'énergie'),
      item('absolute', 'Emprunt collectif', 'L\'assemblée générale décide que le syndicat souscrit auprès de ' + variable('emprunt.banque', 'banque') + ' un emprunt de ' + variable('emprunt.montant', 'montant') + ' € sur ' + variable('emprunt.duree', 'durée, au plus 25 ans') + ', aux conditions jointes à la convocation, pour financer les travaux votés.'),
      item('absolute', 'Demande des aides', 'L\'assemblée générale mandate le syndic pour demander, au nom du syndicat, les aides publiques et les primes auxquelles les travaux donnent droit.')
    ],
    'fr-urgent': [
      ...bureau,
      info('Information sur les travaux urgents', 'Le syndic a fait exécuter les travaux suivants, nécessaires à la sauvegarde de l\'immeuble : ' + variable('urgence.motif', 'nature, date et motif de l\'urgence') + '. Ce point n\'est pas soumis au vote.'),
      item('simple', 'Ratification des travaux urgents', 'L\'assemblée générale ratifie les travaux urgents engagés par le syndic et confiés à ' + variable('urgence.entreprise', 'entreprise') + ', pour un montant de ' + variable('urgence.montant', 'montant') + ' € TTC.'),
      item('simple', 'Financement des travaux urgents', 'L\'assemblée générale décide de financer ces travaux par ' + variable('urgence.financement', 'fonds de travaux ou appels de fonds, dates et montants') + ', déduction faite de la provision déjà appelée de ' + variable('urgence.provision', 'montant, ou 0') + ' €.')
    ],
    'fr-syndic': [
      ...bureau,
      item('absolute', 'Révocation du syndic', 'L\'assemblée générale révoque le syndic ' + variable('revocation.syndic', 'nom') + ' à compter du ' + variable('revocation.date', 'date') + ', pour les motifs suivants : ' + variable('revocation.motifs', 'inexécutions suffisamment graves') + '.'),
      syndic,
      info('Remise des documents et des fonds', 'L\'ancien syndic remet au nouveau la situation de trésorerie, les fonds, les documents et les archives du syndicat dans les délais prévus par la loi. Ce point n\'est pas soumis au vote.')
    ],
    'fr-cooperative-start': [
      ...bureau,
      item('absolute', 'Adoption de la forme coopérative', 'L\'assemblée générale décide que le syndicat adopte la forme coopérative à compter du ' + variable('cooperative.debut', 'date') + '. Les membres du conseil syndical éliront parmi eux leur président, qui sera le syndic.'),
      council,
      item('simple', 'Désignation du contrôleur des comptes', 'L\'assemblée générale désigne pour contrôler les comptes du syndicat ' + variable('controleur.nom', 'copropriétaire, expert-comptable ou commissaire aux comptes') + ', jusqu\'au ' + variable('controleur.fin', 'date, au plus trois ans') + '.')
    ],
    'fr-rules': [
      ...bureau,
      item('simple', 'Mise en conformité du règlement de copropriété', 'L\'assemblée générale approuve les adaptations du règlement de copropriété rendues nécessaires par les modifications de la loi, selon le projet joint à la convocation.'),
      item('double', 'Modification de l\'usage des parties communes', 'L\'assemblée générale modifie l\'article ' + variable('reglement.article', 'numéro') + ' du règlement de copropriété, relatif à la jouissance, à l\'usage et à l\'administration des parties communes, selon le projet joint à la convocation : ' + variable('reglement.texte', 'nouveau texte') + '.'),
      item('simple', 'Publication de la modification', 'L\'assemblée générale mandate ' + variable('publication.notaire', 'notaire') + ' pour établir et publier l\'acte modificatif, pour un coût estimé de ' + variable('publication.cout', 'montant') + ' € réparti entre tous les copropriétaires.')
    ],
    'fr-tourism': [
      ...bureau,
      info('Conditions de l\'interdiction', 'L\'interdiction ne peut viser que les logements qui ne sont pas une résidence principale, et seulement si le règlement interdit déjà toute activité commerciale dans les lots qui n\'y sont pas destinés. Ce point n\'est pas soumis au vote.'),
      item('double', 'Interdiction des meublés de tourisme', 'L\'assemblée générale modifie le règlement de copropriété pour interdire la location en meublé de tourisme des lots à usage d\'habitation qui ne constituent pas une résidence principale, selon le projet joint à la convocation.'),
      item('simple', 'Publication de la modification', 'L\'assemblée générale mandate ' + variable('publication.notaire', 'notaire') + ' pour établir et publier l\'acte modificatif, pour un coût estimé de ' + variable('publication.cout', 'montant') + ' € réparti entre tous les copropriétaires.')
    ],
    'fr-sale': [
      ...bureau,
      item('double', 'Vente d\'une partie commune', 'L\'assemblée générale décide de vendre à ' + variable('vente.acquereur', 'nom') + ' la partie commune suivante : ' + variable('vente.description', 'description et surface') + ', pour ' + variable('vente.prix', 'montant') + ' €. Sa conservation n\'est pas nécessaire au respect de la destination de l\'immeuble.'),
      item('double', 'Modification de l\'état descriptif de division et des charges', 'L\'assemblée générale approuve la création du lot correspondant et la nouvelle répartition des tantièmes et des charges qui résulte de la vente, selon le projet joint à la convocation.'),
      item('double', 'Pouvoir au syndic', 'L\'assemblée générale donne pouvoir au syndic pour signer l\'acte de vente et l\'acte modificatif, aux frais de ' + variable('vente.frais', 'acquéreur ou syndicat') + '.')
    ],
    'fr-private-works': [
      ...bureau,
      item('absolute', 'Travaux d\'un copropriétaire sur les parties communes', 'L\'assemblée générale autorise ' + variable('privatif.demandeur', 'nom et lot') + ' à réaliser à ses frais, conformément à la destination de l\'immeuble, les travaux suivants qui affectent les parties communes ou l\'aspect extérieur : ' + variable('privatif.description', 'description, selon le dossier joint') + '. Ils sont réalisés dans les règles de l\'art, par des entreprises assurées.')
    ],
    'fr-charging': [
      ...bureau,
      item('simple', 'Étude de l\'installation électrique', 'L\'assemblée générale décide de faire étudier l\'adéquation de l\'installation électrique avec des points de recharge pour véhicules électriques par ' + variable('etude.prestataire', 'nom') + ', pour ' + variable('etude.ttc', 'montant') + ' € TTC.'),
      item('absolute', 'Installation d\'une infrastructure collective', 'L\'assemblée générale décide de faire installer par ' + variable('installation.entreprise', 'entreprise') + ' l\'infrastructure électrique qui alimente les places de stationnement, pour ' + variable('installation.ttc', 'montant') + ' € TTC.'),
      item('simple', 'Convention avec un opérateur, sans frais pour le syndicat', 'L\'assemblée générale approuve la convention avec ' + variable('convention.operateur', 'opérateur') + ', qui installe et exploite l\'infrastructure sans frais pour le syndicat, selon le projet joint à la convocation.')
    ],
    'fr-lawsuit': [
      ...bureau,
      item('simple', 'Autorisation d\'agir en justice', 'L\'assemblée générale autorise le syndic à agir en justice au nom du syndicat contre ' + variable('action.defendeurs', 'personnes visées') + ', devant toutes les juridictions compétentes, pour ' + variable('action.objet', 'objet et nature de l\'action, désordres concernés') + '.'),
      item('simple', 'Avocat et financement', 'L\'assemblée générale approuve le choix de ' + variable('avocat.nom', 'avocat') + ' et un budget de ' + variable('avocat.budget', 'montant') + ' €, appelé le ' + variable('avocat.appel', 'date') + '.')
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
