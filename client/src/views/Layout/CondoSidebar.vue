<template>
  <v-navigation-drawer width="280">
    <v-list-item :title="$t('condo.title')"></v-list-item>

    <v-divider></v-divider>

    <v-list density="compact" v-if="condoStore.id === $route.params.condoid">
      <v-list-item @click="$router.push(getCondoLink('dashboard'))" prepend-icon="mdi-view-dashboard" :title="$t('menu.dashboard')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('details'))" prepend-icon="mdi-details" :title="$t('menu.condodetails')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('task'))" prepend-icon="mdi-content-paste" :title="$t('menu.tasks')"></v-list-item>
      <template v-if="condoStore.isSCI">
        <v-list-item v-for="item in sciMenu.filter(({ audit }) => !audit || condoStore.canAudit)" :key="item.link" @click="$router.push(getCondoLink(item.link))" :prepend-icon="item.icon" :title="$t(item.title)"></v-list-item>
      </template>
      <v-list-group v-else value="finance">
        <template v-slot:activator="{ props }">
          <v-list-item v-bind="props" prepend-icon="mdi-currency-eur" :title="$t('menu.finance')"></v-list-item>
        </template>
        <v-list-item v-if="condoStore.properties.simplified" @click="$router.push(getCondoLink('accounting/cashbook'))" :title="$t('cashbook.title')"></v-list-item>
        <v-list-item @click="$router.push(getCondoLink('expenses'))" :title="$t('menu.expenses')"></v-list-item>
        <v-list-item @click="$router.push(getCondoLink('accounting'))" :title="$t('menu.accounting')"></v-list-item>
        <v-list-item @click="$router.push(getCondoLink('fundraisings'))" :title="$t('menu.fundraising')"></v-list-item>
        <template v-if="condoStore.canAudit">
          <v-list-item @click="$router.push(getCondoLink('bank'))" :title="$t('bank.title')"></v-list-item>
          <v-list-item @click="$router.push(getCondoLink('debits'))" :title="$t('debits.title')"></v-list-item>
          <v-list-item @click="$router.push(getCondoLink('payments'))" :title="$t('online.title')"></v-list-item>
          <v-list-item @click="$router.push(getCondoLink('einvoices'))" :title="$t('einvoice.title')"></v-list-item>
        </template>
      </v-list-group>
      <v-list-group value="management">
        <template v-slot:activator="{ props }">
          <v-list-item v-bind="props" prepend-icon="mdi-home-city" :title="$t('manage.title')"></v-list-item>
        </template>
        <v-list-item v-for="item in managementMenu.filter(({ audit }) => !audit || condoStore.canAudit)" :key="item.link" @click="$router.push(getCondoLink(item.link))" :title="$t(item.title)"></v-list-item>
      </v-list-group>
      <v-list-item v-if="!condoStore.isOwner" @click="$router.push(getCondoLink('meeting'))" prepend-icon="mdi-gavel" :title="$t('menu.meetings')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('document'))" prepend-icon="mdi-file-document-multiple" :title="$t('menu.documents')"></v-list-item>
      <v-list-item v-if="condoStore.canAudit" @click="$router.push(getCondoLink('mail'))" prepend-icon="mdi-email-seal" :title="$t('mail.title')"></v-list-item>
      <v-list-item v-if="hasPlan" @click="$router.push(getCondoLink('plan'))" prepend-icon="mdi-star-circle" :title="$t('plan.title')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('message'))" prepend-icon="mdi-message" :title="$t('menu.messages')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('notification'))" prepend-icon="mdi-bell" :title="$t('menu.notifications')"></v-list-item>
      <v-list-item @click="$router.push('/help')" prepend-icon="mdi-help-circle" :title="$t('menu.help')"></v-list-item>
    </v-list>
  </v-navigation-drawer>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import ConnectorService from '@/services/ConnectorService'

export default {
  data: () => ({
    hasPlan: false,
    // The same pages for a condominium and an SCI
    managementMenu: [
      { link: 'calendar', title: 'calendar.title' },
      { link: 'matters', title: 'matter.title' },
      { link: 'poll', title: 'poll.title' },
      { link: 'logbook', title: 'logbook.title' },
      { link: 'worksplan', title: 'worksplan.title' },
      { link: 'late', title: 'late.title', audit: true },
      { link: 'suppliers', title: 'supplier.title', audit: true },
      { link: 'meters', title: 'meter.title', audit: true },
      { link: 'letters', title: 'letter.title', audit: true }
    ],
    sciMenu: [
      { link: 'rentals', icon: 'mdi-home-account', title: 'sci.rentals' },
      { link: 'seasonal', icon: 'mdi-beach', title: 'sci.seasonal.title' },
      { link: 'operations', icon: 'mdi-swap-horizontal', title: 'sci.operations' },
      { link: 'bank', icon: 'mdi-bank-transfer', title: 'bank.title', audit: true },
      { link: 'debits', icon: 'mdi-bank-transfer-in', title: 'debits.title', audit: true },
      { link: 'payments', icon: 'mdi-link-variant', title: 'online.title', audit: true },
      { link: 'einvoices', icon: 'mdi-receipt-text-outline', title: 'einvoice.title', audit: true },
      { link: 'deadlines', icon: 'mdi-calendar-clock', title: 'sci.deadlines.title' },
      { link: 'result', icon: 'mdi-file-percent', title: 'sci.result' },
      { link: 'accounting', icon: 'mdi-calculator', title: 'menu.accounting' }
    ]
  }),
  computed: {
    ...mapStores(useCondoStore),
    /** The managers see the plan of the service, when there is one. */
    managed () {
      return this.condoStore.id === this.$route.params.condoid && this.condoStore.canAudit && this.condoStore.id
    }
  },
  watch: {
    managed: {
      immediate: true,
      async handler (condoid) {
        this.hasPlan = !!condoid && await ConnectorService.call(condoid, 'get', '/plan').then(({ enabled }) => enabled, () => false)
      }
    }
  },
  methods: {
    getCondoLink (sublink) {
      return '/condominium/' + this.$route.params.condoid + '/' + sublink
    }
  }
}
</script>
