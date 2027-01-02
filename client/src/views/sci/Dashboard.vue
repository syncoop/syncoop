<template>
  <div>
    <v-card v-if="exampleOffice" variant="outlined" class="mb-6 pa-4">
      <h2 class="text-headline-small">{{ exampleOffice.agency.brand }}</h2>
      <div class="d-flex flex-wrap ga-2 my-3">
        <v-btn v-for="entry in exampleSections" :key="entry[0]" :variant="exampleSection === entry[0] ? 'tonal' : 'text'" size="small" @click="exampleSection = entry[0]">{{ entry[1] }}</v-btn>
      </div>
      <AgencyInbox v-if="exampleSection === 'inbox'" :office="exampleOffice" :hoa="condoid" />
      <Agency v-else-if="exampleSection !== 'property'" :key="exampleSection" :office="{ ...exampleOffice, start: exampleSection || exampleOffice.start }" :hoa="condoid" />
    </v-card>
    <template v-if="!exampleOffice || exampleSection === 'property'">
      <div class="d-flex align-center ga-2 mb-5">
        <h3 data-tour="entity" class="text-headline-large">{{ condoStore.properties.name }}</h3>
        <GuidedTour :key="condoid" :tour="isOwner ? 'rental' : 'sci'" />
      </div>
      <GuideCard ref="guide" :condoid="condoid" />
      <ContactSharing class="mb-5" />
      <v-tabs v-model="view" color="primary" data-tour="views" class="mb-4">
        <v-tab value="investor">{{ $t(exampleOffice || parentHOA?.profile === 'professional' ? 'office.performanceView' : 'sci.performance.investor') }}</v-tab>
        <v-tab value="accounting">{{ $t(exampleOffice || parentHOA?.profile === 'professional' ? 'office.booksView' : 'sci.performance.accounting') }}</v-tab>
      </v-tabs>
      <InvestorPanel v-if="view === 'investor'" :key="preference" class="mb-5" />
      <v-row>
        <v-col cols="12" sm="6" :md="12 / tiles.length" v-for="tile in tiles" :key="tile.key">
          <v-card :data-tour="tile.key" height="100%" :to="'/condominium/' + condoid + '/' + tile.link">
            <v-card-subtitle class="pt-4 text-wrap">{{ $t('sci.dashboard.' + tile.key) }}</v-card-subtitle>
            <v-card-title :class="{ 'text-red': tile.alert }">{{ tile.value }}</v-card-title>
          </v-card>
        </v-col>
      </v-row>

      <v-card class="mt-6" v-if="canWrite">
        <v-card-title>{{ $t('task.suggestions') }}</v-card-title>
        <Suggestions :condoid="condoid" :suggestions="suggestions" :can-write="canWrite" @changed="refresh" />
        <v-card-text v-if="loaded && suggestions.length === 0">{{ $t('task.nosuggestion') }}</v-card-text>
      </v-card>

      <v-card class="mt-6">
        <v-card-title data-tour="partners">{{ $t('sci.associates') }}</v-card-title>
        <AssociatesTable :associates="associates" />
      </v-card>
      <ReferenceDocuments v-if="!condoStore.isOwner" @uploaded="$refs.guide.refresh()" />
    </template>
  </div>
</template>

<script>
import AssociatesTable from '@/components/sci/AssociatesTable.vue'
import ContactSharing from '@/components/ContactSharing.vue'
import ReferenceDocuments from '@/components/ReferenceDocuments.vue'
import GuideCard from '@/components/GuideCard.vue'
import GuidedTour from '@/components/GuidedTour.vue'
import Suggestions from '@/components/Suggestions.vue'
import { useUIStore } from '@/store/ui'
import CondominiumService from '@/services/CondominiumService'
import { formatAmount } from '@/plugins/format'
import sci from '@/utils/sci'
import InvestorPanel from '@/components/sci/InvestorPanel.vue'
import { demo } from '@/demo'
import AgencyInbox from '../HOA/AgencyInbox.vue'
import Agency from '../HOA/Agency.vue'
import { useAuthStore } from '@/store/auth'

export default {
  name: 'SCIDashboard',
  inject: { parentHOA: { default: null } },
  mixins: [sci],
  components: {
    AgencyInbox, Agency,
    InvestorPanel,
    ReferenceDocuments,
    ContactSharing,
    AssociatesTable,
    GuideCard,
    GuidedTour,
    Suggestions
  },
  data: () => ({
    exampleOffice: demo.office,
    exampleSection: '',
    exampleSections: [['', demo.office?.standalone ? 'Mise en location' : 'Gestion locative'], ['prospect', 'Recherche acquéreur'], ['sale', 'Vente et offre'],
      ...(demo.office?.enquiries ? [['inbox', 'Boîte de réception'], ['property', 'Dossier de Chloé']] : [])],
    choices: {},
    overview: {},
    suggestions: [],
    associates: [],
    loaded: false
  }),
  computed: {
    preference () {
      return 'dashboard:' + useAuthStore().user._id + ':' + this.condoid
    },
    view: {
      get () {
        const saved = this.choices[this.preference] || localStorage.getItem(this.preference)
        return ['investor', 'accounting'].includes(saved) ? saved : this.regime === 'is' ? 'accounting' : 'investor'
      },
      set (value) {
        this.choices[this.preference] = value
        localStorage.setItem(this.preference, value)
      }
    },
    tiles () {
      const { balance = 0, late = 0, leases = 0, drafts = 0 } = this.overview
      return [
        { key: 'balance', value: formatAmount(-balance) + ' €', link: 'operations', alert: balance > 0 },
        { key: 'late', value: formatAmount(late) + ' €', link: 'rentals', alert: late > 0 },
        { key: 'leases', value: leases, link: 'rentals' },
        { key: 'drafts', value: drafts, link: 'operations' }
      ].filter(tile => this.view === 'accounting' || tile.key !== 'balance')
    }
  },
  mounted: function () {
    if (!this.exampleOffice?.standalone) this.refresh()
  },
  methods: {
    async refresh () {
      try {
        const [overview, associates, { tasks, suggestions, waiting }] = await Promise.all([this.get('/overview'), this.get('/associates'), CondominiumService.getTasks(this.condoid)])
        Object.assign(this, { overview, associates, suggestions, loaded: true })
        if (this.canWrite) {
          useUIStore().showWork({ tasks, suggestions, waiting })
        }
      } catch (error) {
        this.showError(error)
      }
    }
  }
}
</script>
