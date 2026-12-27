<template>
  <!-- The documents of a lease are written in French, whatever the language of the application: they are read with the French law -->
  <div v-if="letter" id="letter" lang="fr" class="bg-white pa-8">
    <v-row class="mb-4">
      <v-col>
        <strong>{{ getLessorName(condo) }}</strong>
        <template v-if="company.address"><br />{{ company.address.street }}<br />{{ company.address.postalcode }} {{ company.address.city }}</template>
        <template v-if="company.siren"><br />SIREN {{ company.siren }}<template v-if="company.vat"><br />TVA {{ getVatNumber(company.siren) }}</template></template>
      </v-col>
      <v-col v-if="kind !== 'lease' && kind !== 'guarantee' && kind !== 'inspection'">
        <strong>{{ tenant }}</strong>
        <template v-if="letter.lease.business"><br />{{ people }}</template>
        <template v-if="property?.address"><br />{{ property.address.street }}<br />{{ property.address.postalcode }} {{ property.address.city }}</template>
        <template v-if="letter.lease.business?.siren"><br />SIREN {{ letter.lease.business.siren }}</template>
      </v-col>
    </v-row>

    <template v-if="kind === 'lease'">
      <h1 class="text-headline-large mb-2">{{ leaseTitle }}</h1>
      <p v-if="law" class="mb-4"><small>{{ law }}</small></p>
      <p v-else class="mb-4"><small>{{ { mobility: 'Titre Ier ter', furnished: 'Titre Ier bis', student: 'Titre Ier bis' }[letter.lease.kind] || 'Titre Ier' }} de la loi n° 89-462 du 6 juillet 1989{{ letter.lease.kind === 'mobility' ? '' : ' - contrat type du décret n° 2015-587 du 29 mai 2015' }}</small></p>
      <section v-for="(article, index) in articles" :key="article.title">
        <h2 class="text-title-large mt-5 mb-2">{{ index + 1 }}. {{ article.title }}</h2>
        <p v-for="(line, position) in article.lines" :key="position" class="text-pre-line mb-2">{{ line }}</p>
      </section>
    </template>

    <template v-else-if="['notice', 'settlement', 'correction'].includes(kind)">
      <h1 class="text-headline-large mb-4">{{ chargeTitle }}</h1>
      <p v-if="kind === 'correction'">Rectifie la facture {{ figures.corrects.number }} du {{ formatDay(figures.corrects.date) }}.</p>
      <p>{{ property?.label }}<template v-if="kind !== 'settlement'"> - période du {{ formatDay(figures.fromdate) }} au {{ formatDay(figures.todate) }}</template></p>
      <v-table density="compact" class="my-4">
        <tbody>
          <template v-if="kind === 'settlement'">
            <tr v-for="(item, index) in figures.statement?.items" :key="index"><td>{{ item.label }} ({{ formatAmount(item.amount) }} €)</td><td class="text-right">{{ formatAmount(item.part) }} €</td></tr>
            <tr><td>Provisions versées</td><td class="text-right">- {{ formatAmount(figures.statement?.provisions) }} €</td></tr>
          </template>
          <template v-else>
            <tr v-if="figures.rent || kind === 'notice'"><td>Loyer</td><td class="text-right">{{ formatAmount(figures.rent) }} €</td></tr>
            <tr v-if="figures.charges"><td>Charges</td><td class="text-right">{{ formatAmount(figures.charges) }} €</td></tr>
          </template>
          <template v-if="figures.vat">
            <tr><td>Total hors taxe</td><td class="text-right">{{ formatAmount(figures.rent + figures.charges) }} €</td></tr>
            <tr><td>TVA {{ figures.vatrate }} %</td><td class="text-right">{{ formatAmount(figures.vat) }} €</td></tr>
          </template>
          <tr><td><strong>{{ figures.total < 0 ? 'En votre faveur' : 'Total' }}</strong></td><td class="text-right"><strong>{{ formatAmount(Math.abs(figures.total)) }} €</strong></td></tr>
          <template v-if="figures.aid">
            <tr><td>Aide au logement versée par la {{ figures.office === 'msa' ? 'MSA' : 'Caf' }} au bailleur</td><td class="text-right">- {{ formatAmount(figures.aid) }} €</td></tr>
            <tr><td><strong>Reste à votre charge</strong></td><td class="text-right"><strong>{{ formatAmount(figures.total - figures.aid) }} €</strong></td></tr>
          </template>
        </tbody>
      </v-table>
      <p>{{ figures.total < 0 ? (kind === 'correction' ? 'Cette somme est déduite de ce que vous devez, ou de vos prochaines échéances.' : 'Cette somme sera déduite de vos prochaines échéances.') : 'À payer au plus tard le ' + formatDay(figures.duedate) + '.' }}</p>
      <p v-if="figures.late > 0 && kind === 'notice'" class="mt-2">Vos loyers restant dus à ce jour s'élèvent à {{ formatAmount(figures.late) }} €.</p>
      <p v-if="kind === 'settlement'" class="mt-4">Les pièces justificatives sont tenues à votre disposition pendant six mois. Vous pouvez demander le paiement en douze fois lorsque la régularisation vous est adressée plus d'un an après la fin de l'année concernée.</p>
      <p v-if="figures.vat" class="mt-4"><small>Prestation de services. TVA exigible à l'encaissement. Pas d'escompte pour paiement anticipé. En cas de retard, des pénalités au taux d'intérêt appliqué par la Banque centrale européenne à son opération de refinancement la plus récente majoré de 10 points sont dues, ainsi qu'une indemnité forfaitaire pour frais de recouvrement de 40 €.</small></p>
      <p v-else-if="kind === 'notice'" class="mt-4"><small>Cet avis n'est pas une quittance.</small></p>
    </template>

    <template v-else-if="kind === 'revision'">
      <h1 class="text-headline-large mb-4">Révision du loyer</h1>
      <p>Conformément à votre bail, le loyer de « {{ property?.label }} » est révisé à compter du {{ formatDay(figures.date) }}.</p>
      <v-table density="compact" class="my-4">
        <tbody>
          <tr v-if="figures.before"><td>Indice {{ figures.type }} de référence ({{ figures.before.quarter }})</td><td class="text-right">{{ figures.before.value }}</td></tr>
          <tr><td>Nouvel indice {{ figures.type }} ({{ figures.index.quarter }})</td><td class="text-right">{{ figures.index.value }}</td></tr>
          <tr><td>Loyer actuel</td><td class="text-right">{{ formatAmount(figures.previous) }} €</td></tr>
          <tr><td><strong>Nouveau loyer</strong></td><td class="text-right"><strong>{{ formatAmount(figures.rent) }} €</strong></td></tr>
          <tr><td>Charges</td><td class="text-right">{{ formatAmount(figures.charges) }} €</td></tr>
        </tbody>
      </v-table>
      <p v-if="figures.before">Calcul : {{ formatAmount(figures.previous) }} € × {{ figures.index.value }} / {{ figures.before.value }}</p>
    </template>

    <template v-else-if="kind === 'formalnotice'">
      <h1 class="text-headline-large mb-4">Mise en demeure</h1>
      <p>Lettre recommandée avec demande d'avis de réception</p>
      <p class="my-4">Sauf erreur ou omission de notre part, les sommes suivantes restent dues au titre de la location de « {{ property?.label }} » :</p>
      <v-table density="compact" class="my-4">
        <tbody>
          <tr v-for="(call, index) in figures.calls" :key="index"><td>{{ call.type === 'fee' ? call.label : (call.type === 'settlement' ? 'Régularisation des charges ' : 'Échéance ') + call.period }}, due le {{ formatDay(call.duedate) }}</td><td class="text-right">{{ formatAmount(call.remaining) }} €</td></tr>
          <tr><td><strong>Total</strong></td><td class="text-right"><strong>{{ formatAmount(figures.total) }} €</strong></td></tr>
        </tbody>
      </v-table>
      <p>Nous vous mettons en demeure de payer cette somme dans un délai de {{ values.days }} jours à compter de la réception de cette lettre. À défaut, nous pourrons faire délivrer un commandement de payer et saisir la justice. Cette somme porte intérêt au taux légal à compter de la présente mise en demeure (article 1231-6 du code civil).</p>
      <p class="mt-4">Si vous rencontrez des difficultés, contactez-nous sans attendre afin de convenir d'un échéancier.<template v-if="isDwelling"> L'agence départementale d'information sur le logement (ADIL) peut aussi vous renseigner gratuitement.</template></p>
    </template>

    <template v-else-if="kind === 'insurance'">
      <h1 class="text-headline-large mb-4">Demande d'attestation d'assurance</h1>
      <p>En tant que locataire de « {{ property?.label }} », vous devez être assuré contre les risques locatifs pendant toute la durée du bail, et en justifier chaque année à la demande du bailleur.</p>
      <p class="mt-4">Nous vous remercions de nous transmettre l'attestation d'assurance en cours de validité.</p>
    </template>

    <template v-else-if="kind === 'guarantee'">
      <h1 class="text-headline-large mb-4">Acte de cautionnement solidaire</h1>
      <p><strong>{{ values.guarantor }}</strong><template v-if="values.birth">, {{ values.birth }}</template>, demeurant {{ values.guarantoraddress }}, se porte caution solidaire de {{ tenant }}, sans bénéfice de discussion ni de division, envers {{ getLessorName(condo) }}, bailleur, pour le bail de « {{ property?.label }} »{{ getAddress(property?.address) }} prenant effet le {{ formatDay(letter.lease.startdate) }}.</p>
      <p class="mt-4">Le loyer est de {{ formatAmount(figures.rent) }} € par {{ letter.lease.kind === 'rural' ? 'an' : 'mois' }}, avec {{ formatAmount(figures.charges) }} € de charges.
        <template v-if="letter.lease.index">Il est révisé chaque année selon l'évolution de l'indice {{ letter.lease.index.type }}, avec pour référence {{ letter.lease.index.type === 'INF' ? 'l\'année' : 'le trimestre' }} {{ letter.lease.index.quarter }}, de valeur {{ letter.lease.index.value }}.</template></p>
      <p class="mt-4">L'engagement couvre les loyers révisés, les charges, les réparations locatives, les indemnités d'occupation et les intérêts, dans la limite de {{ formatAmount(values.limit) }} €. Il est pris {{ values.until ? 'jusqu\'au ' + values.until : 'pour une durée indéterminée' }}.</p>
      <p v-if="isDwelling" class="mt-4">« Lorsque le cautionnement d'obligations résultant d'un contrat de location conclu en application du présent titre ne comporte aucune indication de durée ou lorsque la durée du cautionnement est stipulée indéterminée, la caution peut le résilier unilatéralement. La résiliation prend effet au terme du contrat de location, qu'il s'agisse du contrat initial ou d'un contrat reconduit ou renouvelé, au cours duquel le bailleur reçoit notification de la résiliation. » (article 22-1 de la loi du 6 juillet 1989)</p>
      <p class="mt-4">Mention à écrire par la caution : elle s'engage à payer au créancier ce que lui doit le débiteur en cas de défaillance de celui-ci, dans la limite d'un montant en principal et accessoires exprimé en toutes lettres et en chiffres, et reconnaît ne pas pouvoir exiger qu'il poursuive d'abord le débiteur.</p>
      <div class="blank"></div>
      <p>La caution reconnaît avoir reçu un exemplaire du bail.</p>
    </template>

    <template v-else-if="kind === 'inspection'">
      <h1 class="text-headline-large mb-4">État des lieux {{ letter.inspection.type === 'in' ? "d'entrée" : 'de sortie' }} du {{ formatDay(letter.inspection.date) }}</h1>
      <p>Logement : {{ property?.label }}{{ getAddress(property?.address) }}<br />Bailleur : {{ getLessorName(condo) }}{{ getAddress(company.address) }}<br />Locataire : {{ tenant }}
        <template v-if="letter.previous"><br />Date de l'état des lieux d'entrée : {{ formatDay(letter.previous.date) }}</template>
        <template v-if="letter.inspection.address"><br />Nouvelle adresse du locataire : {{ letter.inspection.address }}</template></p>
      <v-table density="compact" class="my-4">
        <thead><tr><th>Compteurs et clés</th><th v-if="letter.previous">Entrée</th><th>{{ letter.previous ? 'Sortie' : 'Relevé' }}</th></tr></thead>
        <tbody>
          <tr v-for="line in counters" :key="line.label"><td>{{ line.label }}</td><td v-if="letter.previous">{{ line.before }}</td><td>{{ line.value }}</td></tr>
        </tbody>
      </v-table>
      <section v-for="(room, index) in letter.inspection.rooms" :key="index" class="keep">
        <h2 class="text-title-large mt-4">{{ room.name }}</h2>
        <v-table density="compact">
          <tbody>
            <tr v-for="(item, position) in room.items" :key="position">
              <td>{{ item.label }}</td><td v-if="letter.previous">Entrée : {{ describe(findBefore(room, item)) }}</td><td>{{ letter.previous ? 'Sortie : ' : '' }}{{ describe(item) }}</td>
            </tr>
          </tbody>
        </v-table>
      </section>
      <section v-if="letter.inspection.furniture?.length > 0">
        <h2 class="text-title-large mt-4">Inventaire et état du mobilier</h2>
        <v-table density="compact">
          <tbody>
            <tr v-for="(item, index) in letter.inspection.furniture" :key="index">
              <td>{{ item.label }}</td><td v-if="letter.previous">Entrée : {{ describeFurniture(letter.previous.furniture?.find(({ label }) => label === item.label)) }}</td><td>{{ letter.previous ? 'Sortie : ' : '' }}{{ describeFurniture(item) }}</td>
            </tr>
          </tbody>
        </v-table>
      </section>
      <p v-if="letter.inspection.note" class="mt-4 text-pre-line">{{ letter.inspection.note }}</p>
      <p v-if="letter.inspection.type === 'in'" class="mt-4">Le locataire peut demander de compléter cet état des lieux pendant dix jours, et pendant le premier mois de la période de chauffe pour les éléments de chauffage.</p>
    </template>

    <div class="keep mt-8">
      <p>Fait{{ values.place ? ' à ' + values.place : '' }} le {{ kind === 'lease' || kind === 'guarantee' || kind === 'inspection' ? '____________________' : formatDay(letter.date) }}{{ signers.length > 1 ? ', en autant d\'exemplaires que de parties' : '' }}.</p>
      <v-row class="mt-4"><v-col v-for="signer in signers" :key="signer" :cols="signers.length > 2 ? 6 : undefined"><p>{{ signer }}</p><div class="blank"></div></v-col></v-row>
    </div>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'
import { formatAmount } from '@/plugins/format'
import { getLeaseArticles } from '@/utils/leasetext'
import { formatDay, getLessorName, getTenantName, getVatNumber } from '@/utils/sci'

const TITLES = {
  empty: 'Contrat de location d\'un logement vide', furnished: 'Contrat de location d\'un logement meublé', student: 'Contrat de location d\'un logement meublé à un étudiant', mobility: 'Bail mobilité',
  commercial: 'Bail commercial', professional: 'Bail professionnel', shortterm: 'Bail dérogatoire', parking: 'Contrat de location d\'un emplacement de stationnement', other: 'Contrat de location'
}
const LAWS = {
  commercial: 'Articles L. 145-1 et suivants du code de commerce', professional: 'Article 57 A de la loi n° 86-1290 du 23 décembre 1986', shortterm: 'Article L. 145-5 du code de commerce',
  parking: 'Articles 1708 et suivants du code civil', other: 'Articles 1708 et suivants du code civil'
}
const STATES = { new: 'neuf', good: 'bon état', used: 'usagé', bad: 'mauvais état', missing: 'absent' }

export default {
  name: 'LeaseLetter',
  data: () => ({
    letter: undefined
  }),
  computed: {
    chargeTitle () {
      const { number, period, total, vat } = this.figures
      if (this.kind === 'settlement') {
        return 'Régularisation des charges ' + period + (vat ? ' - ' + (total < 0 ? 'avoir ' : 'facture ') + number : '')
      }
      return this.kind === 'correction' && total < 0 ? 'Avoir ' + number : (vat ? 'Facture ' + number : "Avis d'échéance")
    },
    ...mapStores(useCondoStore),
    condo () {
      return this.condoStore.properties
    },
    company () {
      return this.condo.company || {}
    },
    kind () {
      return this.letter.kind
    },
    values () {
      return this.letter.values
    },
    figures () {
      return this.letter.values.figures
    },
    property () {
      return this.letter.property
    },
    tenant () {
      return getTenantName(this.letter.lease)
    },
    people () {
      return getTenantName({ tenants: this.letter.lease.tenants })
    },
    isDwelling () {
      return this.property?.type === 'dwelling'
    },
    leaseTitle () {
      return TITLES[this.letter.lease.kind] || (this.isDwelling ? TITLES.empty : TITLES.commercial)
    },
    law () {
      return LAWS[this.letter.lease.kind] || (this.isDwelling ? undefined : LAWS.commercial)
    },
    articles () {
      return getLeaseArticles({ letter: this.letter, condo: this.condo, tenant: this.tenant + this.getBusiness() })
    },
    signers () {
      const { owners } = this.values
      const lessors = this.kind === 'lease' && owners ? owners.map(({ name }) => 'Le bailleur : ' + name) : ['Le bailleur : ' + (this.company.manager || getLessorName(this.condo))]
      const others = { lease: 'Le locataire (chacun signe et paraphe)', inspection: 'Le locataire', guarantee: 'La caution' }[this.kind]
      return others ? [...lessors, others] : lessors
    },
    counters () {
      const { meters, keys } = this.letter.inspection
      const before = this.letter.previous
      const find = (list, label) => list?.find(item => item.label === label)
      return [
        ...meters.map(({ label, value }) => ({ label, value, before: find(before?.meters, label)?.value })),
        ...keys.map(({ label, count }) => ({ label: 'Clés : ' + label, value: count, before: find(before?.keys, label)?.count }))
      ]
    }
  },
  mounted: function () {
    SCIService.get(this.$route.params.condoid, '/letter/' + this.$route.params.letterid).then((letter) => {
      this.letter = letter
    }, UIService.showRestError)
  },
  methods: {
    formatAmount,
    formatDay,
    getVatNumber,
    getLessorName,
    describeFurniture (item) {
      return item ? item.count + ' - ' + this.describe(item) : '-'
    },
    getAddress (address) {
      return address ? ', ' + [address.street, address.postalcode + ' ' + address.city].join(', ') : ''
    },
    getBusiness () {
      const { business } = this.letter.lease
      return business ? (business.siren ? ', SIREN ' + business.siren : '') + ', représenté par ' + this.people : ''
    },
    describe (item) {
      return item ? STATES[item.state] + (item.comment ? ' - ' + item.comment : '') : '-'
    },
    findBefore ({ name }, { label }) {
      return this.letter.previous.rooms.find(room => room.name === name)?.items.find(item => item.label === label)
    }
  }
}
</script>
<style scoped>
.blank {
  height: 110px;
}
.keep {
  break-inside: avoid;
}
h2 {
  break-after: avoid;
}
</style>
