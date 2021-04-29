<template>
  <div>
  <md-tabs>
    <md-tab id="tab-summary" :md-label="$t('menu.accounting')">

    </md-tab>
    <md-tab id="tab-edit" :md-label="$t('estate.owners')">
      <md-table v-model="estate.owners" md-sort="name" md-sort-order="asc" md-card>
        <md-table-row slot="md-table-row" slot-scope="{ item }">
          <md-table-cell :md-label="$t('user.name')" md-sort-by="name">
            <router-link v-if="item.refs.user !== undefined" :to="{ name: 'User Estate Owner', params: { userid: item.user }}">{{ item.refs.user.contact.firstname }} {{ item.refs.user.contact.lastname }}</router-link>
            <router-link v-if="item.refs.guest !== undefined" :to="{ name: 'Guest Estate Owner', params: { guestid: item.guest }}">{{ item.refs.guest.contact.lastname }} {{ item.refs.guest.contact.firstname }}</router-link>
          </md-table-cell>
          <md-table-cell :md-label="$t('estate.owner_from')" md-sort-by="from">{{ new Date(item.fromDate).toLocaleString() }}</md-table-cell>
          <md-table-cell :md-label="$t('estate.owner_to')" md-sort-by="to"><label v-if="item.toDate !== undefined">{{ new Date(item.toDate).toLocaleString() }}</label></md-table-cell>
        </md-table-row>
      </md-table>
    </md-tab>
  </md-tabs>
  </div>
</template>

<script>
// import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'EstateHistory',
  props: ['estate'],
  data: () => ({
    showSuccess: false,
    showError: false,
    latestError: null
  }),
  mounted: function () {
    if (this.estate) {
      // TODO: get accounting history here
    }
  },
  methods: {
  }
}
</script>
