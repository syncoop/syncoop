<template>
  <div>
    <v-tabs v-model="tab">
      <v-tab value="accounting">
        {{ $t('menu.accounting') }}
      </v-tab>
      <v-tab value="owners">
        {{ $t('estate.owners') }}
      </v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="accounting">
        <label>{{ $t('form.notavailable') }}</label>
      </v-tabs-window-item>
      <v-tabs-window-item value="owners">
        <v-data-table :headers="headers" :items="estate.owners" :sort-by="[{ key: 'fullname' }]">
          <template v-slot:item.fullname="{ item }">
            <span>
              <router-link v-if="item.refs.user !== undefined" :to="{ name: 'User Estate Owner', params: { userid: item.user }}">{{ item.refs.user.contact.firstname }} {{ item.refs.user.contact.lastname }}</router-link>
              <router-link v-if="item.refs.guest !== undefined" :to="{ name: 'Guest Estate Owner', params: { guestid: item.guest }}">{{ item.refs.guest.contact.lastname }} {{ item.refs.guest.contact.firstname }}</router-link>
            </span>
          </template>
          <template v-slot:item.from="{ item }">
            <label>{{ $datetime(item.fromDate) }}</label>
          </template>
          <template v-slot:item.to="{ item }">
            <label v-if="item.toDate !== undefined">{{ $datetime(item.toDate) }}</label>
          </template>
          <template v-slot:no-data>
            <label>{{ $t('form.nodata') }}</label>
          </template>
        </v-data-table>
      </v-tabs-window-item>
    </v-tabs-window>
  </div>
</template>

<script>
export default {
  name: 'EstateHistory',
  props: ['estate'],
  data: () => ({
    tab: 'accounting',
    showSuccess: false,
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      title: this.$t('user.name'),
      key: 'fullname',
      sortable: true
    }, {
      title: this.$t('estate.owner_from'),
      key: 'from',
      sortable: true
    }, {
      title: this.$t('estate.owner_to'),
      key: 'to',
      sortable: true
    }]
    if (this.estate) {
      // TODO: get accounting history here
    }
  }
}
</script>
