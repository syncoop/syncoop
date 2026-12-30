<template>
  <v-navigation-drawer width="280">
    <SectionHeader />

    <v-divider></v-divider>

    <template v-if="condoStore.id === $route.params.condoid">
      <v-text-field
        v-model="search" class="mx-3 mt-3" density="compact" variant="outlined"
        prepend-inner-icon="mdi-magnify" :placeholder="$t('menu.search')" :aria-label="$t('menu.search')"
        clearable hide-details @keydown.esc="search = ''" @keydown.enter="openFirst"
      />
      <v-list density="compact" color="primary">
        <template v-for="item in visibleMenu" :key="item.link">
          <v-list-group v-if="item.children" :value="item.link">
            <template #activator="{ props }">
              <v-list-item v-bind="props" :data-tour="item.link" :prepend-icon="item.icon" :title="$t(item.title)" />
            </template>
            <v-list-item v-for="child in item.children" :key="child.link" :to="getCondoLink(child.link)" :title="$t(child.title)" />
          </v-list-group>
          <v-list-item v-else :data-tour="item.link" :to="getCondoLink(item.link)" :prepend-icon="item.icon" :title="$t(item.title)" />
        </template>
        <v-list-subheader v-if="!visibleMenu.length">{{ $t('menu.noResults') }}</v-list-subheader>
      </v-list>
    </template>
  </v-navigation-drawer>
</template>
<script>
import { profile, demo } from '@/demo'
import { mapStores } from 'pinia'
import SectionHeader from './SectionHeader.vue'
import { useCondoStore } from '@/store/condo'
import { support } from '@/services/support'
import ConnectorService from '@/services/ConnectorService'

function normalize (value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

export default {
  components: { SectionHeader },
  data: () => ({
    search: '',
    hasPlan: false,
    // The same pages for a condominium and an SCI
    managementMenu: [
      { link: 'calendar', title: 'calendar.title' },
      { link: 'matters', title: 'matter.title' },
      { link: 'poll', title: 'poll.title' },
      { link: 'logbook', title: 'logbook.title' },
      { link: 'obligations', title: 'ob.title', audit: true },
      { link: 'visits', title: 'office.visit', audit: true },
      { link: 'worksplan', title: 'worksplan.title' },
      { link: 'late', title: 'late.title', audit: true },
      { link: 'suppliers', title: 'supplier.title', audit: true },
      { link: 'meters', title: 'meter.title', audit: true },
      { link: 'letters', title: 'letter.title', audit: true }
    ],
    bankingMenu: [
      { link: 'bank', icon: 'mdi-bank-transfer', title: 'bank.title', audit: true },
      { link: 'debits', icon: 'mdi-bank-transfer-in', title: 'debits.title', audit: true },
      { link: 'payments', icon: 'mdi-link-variant', title: 'online.title', audit: true },
      { link: 'einvoices', icon: 'mdi-receipt-text-outline', title: 'einvoice.title', audit: true }
    ],
    sciMenu: [
      { link: 'rentals', icon: 'mdi-home-account', title: 'sci.rentals' },
      { link: 'seasonal', icon: 'mdi-beach', title: 'sci.seasonal.title' },
      { link: 'operations', icon: 'mdi-swap-horizontal', title: 'sci.operations' },
      { link: 'deadlines', icon: 'mdi-calendar-clock', title: 'sci.deadlines.title' },
      { link: 'result', icon: 'mdi-file-percent', title: 'sci.result' },
      { link: 'accounting', icon: 'mdi-calculator', title: 'menu.accounting' }
    ]
  }),
  computed: {
    ...mapStores(useCondoStore),
    menu () {
      const { canAudit, isSCI, isOwner, properties } = this.condoStore
      const allowed = item => !item.audit || canAudit
      const banking = this.bankingMenu.filter(allowed)
      const finance = isSCI ? this.sciMenu.flatMap(item => item.link === 'operations' ? [item, ...banking] : [item]) : [{
        link: 'finance', title: 'menu.finance', icon: 'mdi-currency-eur',
        children: [
          properties.simplified && { link: 'accounting/cashbook', title: 'cashbook.title' },
          { link: 'expenses', title: 'menu.expenses' },
          { link: 'accounting', title: 'menu.accounting' },
          { link: 'fundraisings', title: 'menu.fundraising' },
          canAudit && { link: 'worksfund', title: 'worksplan.fund.title' },
          ...banking
        ].filter(Boolean)
      }]
      const items = [
        { link: 'dashboard', title: 'menu.dashboard', icon: 'mdi-view-dashboard' },
        { link: 'details', title: 'menu.condodetails', icon: 'mdi-details' },
        { link: 'task', title: 'menu.tasks', icon: 'mdi-content-paste' },
        ...finance,
        { link: 'management', title: 'manage.title', icon: 'mdi-home-city', children: this.managementMenu.filter(item => allowed(item) && (item.link !== 'obligations' || (!isSCI && properties.region === 'fr' && !profile)) && (item.link !== 'visits' || (!isSCI && !support.value))) },
        !isOwner && { link: 'meeting', title: 'menu.meetings', icon: 'mdi-gavel' },
        { link: 'document', title: 'menu.documents', icon: 'mdi-file-document-multiple' },
        canAudit && { link: 'mail', title: 'mail.title', icon: 'mdi-email-seal' },
        this.hasPlan && { link: 'plan', title: 'plan.title', icon: 'mdi-star-circle' },
        { link: 'message', title: 'menu.messages', icon: 'mdi-message' },
        { link: 'notification', title: 'menu.notifications', icon: 'mdi-bell' },
        { link: '/help', title: 'menu.help', icon: 'mdi-help-circle' }
      ].filter(Boolean)
      if (!profile) return items
      const available = item => demo.pages.includes(item.link) && !(isSCI && item.link === 'meeting')
      return items.flatMap(item => {
        if (!item.children) return available(item) ? [item] : []
        const children = item.children.filter(available)
        return children.length ? [{ ...item, children }] : []
      })
    },
    visibleMenu () {
      const query = normalize(this.search || '')
      if (!query) return this.menu
      const matches = item => normalize(this.$t(item.title)).includes(query)
      return this.menu.flatMap(item => {
        const links = item.children || [item]
        return matches(item) ? links : links.filter(matches)
      })
    },
    /** The managers see the plan of the service, when there is one. */
    managed () {
      return this.condoStore.id === this.$route.params.condoid && this.condoStore.canAudit && this.condoStore.id
    }
  },
  watch: {
    '$route.path' () {
      this.search = ''
    },
    managed: {
      immediate: true,
      async handler (condoid) {
        this.hasPlan = !!condoid && !support.value && await ConnectorService.call(condoid, 'get', '/plan').then(({ enabled }) => enabled, () => false)
      }
    }
  },
  methods: {
    openFirst () {
      if (this.search?.trim() && this.visibleMenu.length) {
        this.$router.push(this.getCondoLink(this.visibleMenu[0].link))
        this.search = ''
      }
    },
    getCondoLink (sublink) {
      if (sublink.startsWith('/')) return sublink
      return '/condominium/' + this.$route.params.condoid + '/' + sublink
    }
  }
}
</script>
