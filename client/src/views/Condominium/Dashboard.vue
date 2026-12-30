<template>
  <div class="d-flex flex-column">
    <div class="d-flex align-center ga-2 mb-5">
      <h3 data-tour="building" class="text-headline-large">{{ condoStore.getCondo?.name }}</h3>
      <GuidedTour tour="condo" />
    </div>

    <div v-if="demo" class="d-flex flex-wrap ga-2 mb-4">
      <v-btn v-for="item in examples" :key="item.link" color="primary" variant="tonal" :to="'/condominium/' + condoStore.id + '/' + item.link">{{ $t(item.title) }}</v-btn>
    </div>
    <GuideCard ref="guide" :condoid="$route.params.condoid" />
    <PayNow :condoid="$route.params.condoid" />
    <ContactSharing />
    <NotificationCopies v-if="estates.length && !condo.archived && !condoStore.isSCI" :key="condoStore.id" :condo="condoStore.id" />
    <h4 class="text-headline-small mt-8 mb-4">{{ $t('condo.overview') }}</h4>
    <div class="card-grid">
      <LinkCard data-tour="balance" :title="$t('accounting.balance.title') + ' ' + $t('condo.title')" icon="mdi-bank" :to="'/condominium/' + $route.params.condoid + '/accounting/exercise/' + condo.refs?.account?.exercise + '/account/' + condo.refs?.account?._id">
        <div class="mb-3">{{ $t('accounting.balance.description') }}</div>
        <MoneyValue class="text-headline-small text-no-wrap" :value="money" colored />
      </LinkCard>
      <Indicators v-if="!condoStore.isSCI && (condoStore.canAudit || !condoStore.properties.privatebalances)" :financial-only="!condoStore.canAudit" tiles :ids="[condoStore.id]" :reviews="condoStore.properties.invoiceReviews" />
    </div>

    <template v-if="estates.length > 0">
      <h4 class="text-headline-small mt-8 mb-4">{{ $t('estate.my') }}</h4>
      <div class="card-grid">
        <template v-for="{ lots, rentals } in estateGroups" :key="lots[0]._id">
          <LinkCard :title="lotTitle(lots)" icon="mdi-door" :to="lots.length === 1 ? accountLink(lots[0]) : undefined">
            <div class="mb-3">{{ $t('accounting.balance.description') }}</div>
            <template v-if="lots.length === 1">
              <MoneyValue v-if="lots[0].refs?.account" class="text-headline-small text-no-wrap" :value="lots[0].refs.account.balance?.current" colored />
            </template>
            <template v-else>
              <div v-for="lot in lots" :key="lot._id" class="d-flex flex-wrap justify-space-between align-center ga-2 py-1">
                <router-link v-if="accountLink(lot)" :to="accountLink(lot)">{{ lotTitle([lot]) }}</router-link>
                <span v-else>{{ lotTitle([lot]) }}</span>
                <MoneyValue v-if="lot.refs?.account" :value="lot.refs.account.balance?.current" colored />
              </div>
            </template>
            <template v-if="!condo.archived && !condoStore.isSCI" #actions>
              <v-btn v-for="rental in rentals" :key="rental._id" class="text-wrap h-auto py-2" variant="text" color="primary" prepend-icon="mdi-home-outline"
                :to="{ name: 'Condo Dashboard', params: { condoid: rental._id } }">
                {{ $t('estate.openRental') }}<template v-if="rentals.length > 1"> · {{ rental.name }}</template>
              </v-btn>
              <v-btn v-if="!rentals.length" class="text-wrap h-auto py-2" variant="text" color="primary" prepend-icon="mdi-home-plus-outline"
                :to="{ name: 'Owner Create', query: { source: condo._id, lots: lots.map(lot => lot._id).join(',') } }">
                {{ $t('estate.rental') }}
              </v-btn>
            </template>
          </LinkCard>
        </template>
      </div>
    </template>
    <ReferenceDocuments v-if="!condoStore.isOwner" @uploaded="$refs.guide.refresh()" />
  </div>
</template>

<script>
import { demo, profile } from '@/demo'
import NotificationCopies from '@/components/NotificationCopies.vue'
import Indicators from '@/components/Indicators.vue'
import LinkCard from '@/components/LinkCard.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import { useCondoStore } from '@/store/condo'
import { useUIStore } from '@/store/ui'
import MoneyValue from '@/components/MoneyValue.vue'
import GuideCard from '@/components/GuideCard.vue'
import GuidedTour from '@/components/GuidedTour.vue'
import PayNow from '@/components/PayNow.vue'
import ContactSharing from '@/components/ContactSharing.vue'
import ReferenceDocuments from '@/components/ReferenceDocuments.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoDashboard',
  components: {
    ReferenceDocuments,
    NotificationCopies,
    LinkCard,
    Indicators,
    ContactSharing,
    GuideCard,
    GuidedTour,
    MoneyValue,
    PayNow
  },
  data: () => ({
    condo: {},
    estates: [],
    sending: false
  }),
  computed: {
    demo () { return !!profile },
    examples () {
      return [
        { link: demo.pages.find(p => p.startsWith('meeting/')), title: 'menu.meetings' },
        { link: 'expenses', title: 'menu.expenses' },
        { link: 'fundraisings', title: 'menu.fundraising' },
        { link: 'document', title: 'menu.documents' }
      ].filter(item => item.link)
    },
    ...mapStores(useAuthStore, useCondoStore, useUIStore),
    estateGroups () {
      const groups = new Map()
      for (const lot of [...this.estates].sort((a, b) => a.num - b.num)) {
        const key = lot.group || lot._id
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(lot)
      }
      return [...groups.values()].map(lots => {
        const rentals = new Map()
        for (const lot of lots) {
          for (const rental of lot.refs?.rentals || []) rentals.set(rental._id, rental)
        }
        return { lots, rentals: [...rentals.values()] }
      })
    },
    /** The money on the bank account is a debit. */
    money () {
      return -(this.condo.refs?.account?.balance?.current || 0)
    }
  },
  methods: {
    lotTitle (lots) {
      const numbers = new Intl.ListFormat(this.$i18n.locale).format(lots.map(lot => String(lot.num)))
      return this.$t('estate.numbered', { numbers }, lots.length)
    },
    accountLink (lot) {
      const account = lot.refs?.account
      if (account?.exercise && account._id) return '/condominium/' + this.$route.params.condoid + '/accounting/exercise/' + account.exercise + '/account/' + account._id
    }
  },
  mounted: function () {
    this.condo = this.condoStore.getCondo
    if (this.condoStore.hasWritePermission) {
      CondominiumService.getTasks(this.$route.params.condoid).then(this.uiStore.showWork, UIService.showRestError)
    }

    CondominiumService.getEstates(this.$route.params.condoid, undefined, true, this.authStore.user._id, true).then(
      (estates) => {
        this.estates = estates
      },
      UIService.showRestError
    )
  }
}
</script>
