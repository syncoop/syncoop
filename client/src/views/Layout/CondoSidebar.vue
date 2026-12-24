<template>
  <v-navigation-drawer>
    <v-list-item :title="$t('condo.title')"></v-list-item>

    <v-divider></v-divider>

    <v-list density="compact" v-if="condoStore.id === $route.params.condoid">
      <v-list-item @click="$router.push(getCondoLink('dashboard'))" prepend-icon="mdi-view-dashboard" :title="$t('menu.dashboard')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('details'))" prepend-icon="mdi-details" :title="$t('menu.condodetails')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('task'))" prepend-icon="mdi-content-paste" :title="$t('menu.tasks')"></v-list-item>
      <template v-if="condoStore.isSCI">
        <v-list-item v-for="item in sciMenu" :key="item.link" @click="$router.push(getCondoLink(item.link))" :prepend-icon="item.icon" :title="$t(item.title)"></v-list-item>
      </template>
      <v-list-group v-else value="finance">
        <template v-slot:activator="{ props }">
          <v-list-item v-bind="props" prepend-icon="mdi-currency-eur" :title="$t('menu.finance')"></v-list-item>
        </template>
        <v-list-item @click="$router.push(getCondoLink('expenses'))" :title="$t('menu.expenses')"></v-list-item>
        <v-list-item @click="$router.push(getCondoLink('accounting'))" :title="$t('menu.accounting')"></v-list-item>
        <v-list-item @click="$router.push(getCondoLink('fundraisings'))" :title="$t('menu.fundraising')"></v-list-item>
      </v-list-group>
      <v-list-item @click="$router.push(getCondoLink('meeting'))" prepend-icon="mdi-gavel" :title="$t('menu.meetings')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('document'))" prepend-icon="mdi-file-document-multiple" :title="$t('menu.documents')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('message'))" prepend-icon="mdi-message" :title="$t('menu.messages')"></v-list-item>
      <v-list-item @click="$router.push(getCondoLink('notification'))" prepend-icon="mdi-bell" :title="$t('menu.notifications')"></v-list-item>
      <v-list-item @click="$router.push('/help')" prepend-icon="mdi-help-circle" :title="$t('menu.help')"></v-list-item>
    </v-list>
  </v-navigation-drawer>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'

export default {
  data: () => ({
    sciMenu: [
      { link: 'rentals', icon: 'mdi-home-account', title: 'sci.rentals' },
      { link: 'operations', icon: 'mdi-bank', title: 'sci.operations' },
      { link: 'result', icon: 'mdi-file-percent', title: 'sci.result' },
      { link: 'accounting', icon: 'mdi-calculator', title: 'menu.accounting' }
    ]
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  methods: {
    getCondoLink (sublink) {
      return '/condominium/' + this.$route.params.condoid + '/' + sublink
    }
  }
}
</script>
