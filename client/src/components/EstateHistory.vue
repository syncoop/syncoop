<template>
  <div>
    <v-tabs>
      <v-tab href="#accounting">
        {{ $t('menu.accounting') }}
      </v-tab>
      <v-tab-item id="accounting" key="accounting">
        <label>Not yet available.</label>
      </v-tab-item>

      <v-tab href="#owners">
        {{ $t('estate.owners') }}
      </v-tab>
      <v-tab-item id="owners" key="owners">
        <v-data-table :headers="headers" :items="estate.owners" sort-by="fullname">
          <template v-slot:item.fullname="{ item }">
            <span>
              <router-link v-if="item.refs.user !== undefined" :to="{ name: 'User Estate Owner', params: { userid: item.user }}">{{ item.refs.user.contact.firstname }} {{ item.refs.user.contact.lastname }}</router-link>
              <router-link v-if="item.refs.guest !== undefined" :to="{ name: 'Guest Estate Owner', params: { guestid: item.guest }}">{{ item.refs.guest.contact.lastname }} {{ item.refs.guest.contact.firstname }}</router-link>
            </span>
          </template>
          <template v-slot:item.from="{ item }">
            <label>{{ new Date(item.fromDate).toLocaleString() }}</label>
          </template>
          <template v-slot:item.to="{ item }">
            <label v-if="item.toDate !== undefined">{{ new Date(item.toDate).toLocaleString() }}</label>
          </template>
          <template v-slot:no-data>
            <label>{{ $t('form.nodata') }}</label>
          </template>
        </v-data-table>
      </v-tab-item>
    </v-tabs>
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
    latestError: null,
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('user.name'),
      value: 'fullname',
      sortable: true
    }, {
      text: this.$t('estate.owner_from'),
      value: 'from',
      sortable: true
    }, {
      text: this.$t('estate.owner_to'),
      value: 'to',
      sortable: true
    }]
    if (this.estate) {
      // TODO: get accounting history here
    }
  },
  methods: {
  }
}
</script>
