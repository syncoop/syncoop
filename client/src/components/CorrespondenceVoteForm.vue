<template>
  <!-- Always in French, with every mention of the official model: none of them can be removed (order of July 2nd, 2020) -->
  <section lang="fr">
    <h1 class="text-title-large text-center frame mb-4">FORMULAIRE DE VOTE PAR CORRESPONDANCE</h1>
    <div class="frame mb-4">
      <p><strong>Objet :</strong> ASSEMBLÉE GÉNÉRALE DES COPROPRIÉTAIRES du (des) immeuble(s) sis {{ addresses }}</p>
      <p class="mb-0"><strong>Date et lieu :</strong><br />Le {{ day }}<br />À {{ time }}<br />Adresse : {{ place }}</p>
    </div>
    <p class="recipient">
      <strong>Ce formulaire doit être adressé à :</strong><br />
      {{ hoa.name }}<br />
      {{ hoa.address?.street }}, {{ hoa.address?.postalcode }} {{ hoa.address?.city }}<br />
      {{ assembly.organizer }}<br />
      <strong>Avant la date limite de réception le : {{ deadline }}</strong>
    </p>
    <p><strong>Je soussigné(e) :</strong> {{ getName(owner) || blank }}<br />
      <small>(nom et prénom du copropriétaire, de l'associé ou, en cas d'indivision ou de démembrement du droit de propriété, nom et prénom du mandataire commun)</small></p>
    <p><strong>domicilié(e) au :</strong> {{ home || blank }}</p>
    <p>après avoir pris connaissance de l'ordre du jour et des documents annexés à la convocation ou mis à disposition sur le site en ligne sécurisé de la copropriété,</p>
    <p><strong>souhaite émettre sur chacune des questions soumises à la délibération de l'assemblée générale des copropriétaires convoquée le {{ day }}, à {{ place }}, à {{ time }} le vote exprimé dans le tableau ci-joint</strong> (nombre de pages : ........).</p>
    <p class="mt-6"><strong>Fait à ......................................, le ....................</strong></p>
    <p class="signature">(Signature du copropriétaire, de l'associé ou du mandataire commun)</p>

    <table class="votes page">
      <!-- Repeated on each printed page -->
      <thead>
        <tr>
          <td colspan="5">
            <strong>Adresse du ou des immeubles :</strong> {{ addresses }}<br />
            <strong>Nom du copropriétaire/associé/mandataire commun :</strong> {{ getName(owner) }}<br />
            <strong>Date de l'assemblée :</strong> {{ day }}
          </td>
        </tr>
        <tr>
          <th>IDENTIFICATION DE L'OBJET</th>
          <th>QUESTIONS<br /><small>(suivant leur ordre de présentation à l'ordre du jour)</small></th>
          <th>POUR*</th>
          <th>CONTRE*</th>
          <th>ABSTENTION*</th>
        </tr>
      </thead>
      <tbody v-for="{ item, section } in votable" :key="item._id">
        <tr>
          <td :rowspan="second[item.majority] ? 2 : 1">{{ item.label }}</td>
          <td>{{ section }} - {{ majorities[item.majority] }}</td>
          <td></td><td></td><td></td>
        </tr>
        <tr v-if="second[item.majority]">
          <td>{{ section }} - Second vote éventuel, si la loi le permet : {{ majorities[second[item.majority]] }}</td>
          <td></td><td></td><td></td>
        </tr>
      </tbody>
    </table>
    <p class="signature mt-4">Signature** (du copropriétaire, de l'associé ou du mandataire commun)</p>
    <p><small>*Cocher la case correspondante<br />** Si plusieurs pages de vote, parapher les pages intermédiaires et signer la dernière page</small></p>

    <div class="page legal">
      <h2 class="text-title-medium text-center mb-3">RAPPEL DES DISPOSITIONS LÉGALES ET RÉGLEMENTAIRES</h2>
      <p>Il s'agit du formulaire prévu par <strong>l'alinéa 2 de l'article 17-1 A de la loi n° 65-557 du 10 juillet 1965 qui précise</strong> que :</p>
      <p>« Les copropriétaires peuvent, par ailleurs, voter par correspondance avant la tenue de l'assemblée générale, au moyen d'un formulaire établi conformément à un modèle fixé par arrêté. Si la résolution objet du vote par correspondance est amendée en cours d'assemblée générale, le votant par correspondance ayant voté favorablement est assimilé à un copropriétaire défaillant pour cette résolution. »</p>
      <p>Ce formulaire est régi par les articles 9, alinéa 2, 9 bis, 14, alinéas 1 à 4, 14-1 et 17, alinéa 3, du décret n° 67-223 du 17 mars 1967 modifié pris pour l'application de la loi n° 65-557 du 10 juillet 1965 fixant le statut de la copropriété des immeubles bâtis, selon lesquels :</p>
      <p><strong>Alinéa 2 de l'article 9 :</strong><br />« Le formulaire de vote par correspondance mentionné au deuxième alinéa de l'article 17-1 A est joint à la convocation. »</p>
      <p><strong>Article 9 bis :</strong><br />« Pour être pris en compte lors de l'assemblée générale, le formulaire de vote par correspondance est réceptionné par le syndic au plus tard trois jours francs avant la date de la réunion.<br />Lorsque le formulaire de vote est transmis par courrier électronique à l'adresse indiquée par le syndic, il est présumé réceptionné à la date de l'envoi. »</p>
      <p><strong>Alinéas 1er à 4 de l'article 14 :</strong><br />« Il est tenu une feuille de présence, pouvant comporter plusieurs feuillets, qui indique les nom et domicile de chaque copropriétaire ou associé :<br />
        – présent physiquement ou représenté ;<br />
        – participant à l'assemblée générale par visioconférence, par audioconférence ou par un autre moyen de communication électronique ;<br />
        – ayant voté par correspondance avec mention de la date de réception du formulaire par le syndic. »</p>
      <p><strong>Article 14-1 :</strong><br />« Au moment du vote, le formulaire de vote par correspondance n'est pas pris en compte lorsque le copropriétaire, l'associé ou leur mandataire est présent à l'assemblée générale, quelle que soit la date à laquelle a été établi ou reçu le formulaire de vote par correspondance ou le mandat avec délégation de vote, y compris en cas de délégation de vote sans désignation d'un mandataire. »</p>
      <p><strong>Alinéa 3 de l'article 17 :</strong><br />« Le procès-verbal comporte, sous l'intitulé de chaque question inscrite à l'ordre du jour, le résultat du vote. Il précise les noms et nombre de voix des copropriétaires ou associés qui se sont opposés à la décision, qui se sont abstenus, ou qui sont assimilés à un copropriétaire défaillant en application du deuxième alinéa de l'article 17-1 A de la loi du 10 juillet 1965. »</p>
    </div>
  </section>
</template>

<script>
import { getName, isVotable } from '@/utils/assembly'

export default {
  name: 'CorrespondenceVoteForm',
  props: ['assembly', 'items', 'owner', 'hoa', 'addresses'],
  data: () => ({
    blank: '........................................................................',
    majorities: { simple: 'majorité simple', absolute: 'majorité absolue', double: 'double majorité' },
    // Majority of the second vote, by majority of the first one
    second: { absolute: 'simple', double: 'absolute' }
  }),
  computed: {
    date () {
      return new Date(this.assembly.date)
    },
    day () {
      return this.date.toLocaleDateString('fr-FR')
    },
    time () {
      return this.date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    },
    place () {
      return this.assembly.place || this.blank
    },
    /** Three full days between the reception and the day of the assembly */
    deadline () {
      const { date } = this
      return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 4).toLocaleDateString('fr-FR')
    },
    home () {
      const address = this.owner?.contact?.address
      return address?.street ? address.street + ', ' + address.postalcode + ' ' + address.city : ''
    },
    votable () {
      return this.items.filter(({ item }) => isVotable(item))
    }
  },
  methods: {
    getName
  }
}
</script>
<style scoped>
.page {
  break-before: page;
}

.frame {
  border: 1px solid black;
  padding: 8px;
}

.recipient {
  margin-left: 50%;
}

.signature {
  min-height: 70px;
}

.votes {
  width: 100%;
  border-collapse: collapse;
}

.votes tr {
  break-inside: avoid;
}

.votes th,
.votes td {
  border: 1px solid black;
  padding: 8px;
  text-align: left;
}

.legal {
  font-size: 0.85rem;
}
</style>
