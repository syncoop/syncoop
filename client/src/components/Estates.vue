<template>
  <div>
    <v-data-table :headers="headers" :items="estates" sort-by="fullname">
      <template v-slot:item.fullname="{ item }">
        <label v-if="item.refs.owner && item.refs.owner.contact">{{ item.refs.owner.contact.firstname }} {{ item.refs.owner.contact.lastname }}</label>
      </template>
      <template v-slot:item.balance="{ item }">
        <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + item.refs.account.exercise + '/account/' + item.refs.account._id)" text><MoneyValue :value="item.refs.account.balance.current" v-if="item.refs.account" /></v-btn>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/estate/' + item._id)" icon>
          <v-icon class="mr-2">mdi-eye</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>
    <div class="md-layout md-alignment-bottom-right">
      <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/estate/create')">{{ $t("form.add") }}</v-btn>
    </div>
  </div>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '../services/CondominiumService'

export default {
  name: 'Estates',
  components: {
    MoneyValue
  },
  props: ['condoid', 'estatesetid'],
  data: () => ({
    estates: [],
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('estate.num'),
      value: 'num',
      sortable: true
    }, {
      text: this.$t('user.name'),
      value: 'fullname',
      sortable: true
    }, {
      text: this.$t('accounting.balance.title'),
      value: 'balance',
      sortable: true
    }, {
      text: this.$t('user.email'),
      value: 'refs.owner.contact.email',
      sortable: true
    }, {
      text: this.$t('user.mobile'),
      value: 'refs.owner.contact.mobile',
      sortable: true
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
      sortable: false
    }]
    CondominiumService.getEstates(this.condoid, this.estatesetid).then(
      (estates) => {
        this.estates = estates
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    getEstateLink (estateid) {
      return '/condominium/' + this.condoid + '/estate/' + estateid
    }
  }
}
</script>
