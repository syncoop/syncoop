<template>
  <div>
    <v-alert v-if="!readOnly && missingShares.length > 0" type="warning" color="orange-darken-4" variant="tonal" class="ma-2">
      {{ $t('estate.shares.missing', { nums: missingShares.join(', ') }) }}
      <template v-slot:append>
        <v-btn color="primary" size="small" @click="$refs.shares.open()">{{ $t('estate.shares.fill') }}</v-btn>
      </template>
    </v-alert>
    <p v-if="condoStore.properties.privatebalances && !condoStore.canAudit" class="ma-4 text-medium-emphasis">{{ $t('balances.own') }}</p>
    <v-data-table :headers="headers" :items="estates" :sort-by="[{ key: 'fullname' }]">
      <template v-slot:item.num="{ item }">
        {{ item.num }} <span v-if="item.type" class="text-medium-emphasis">({{ $t('estate.type_' + item.type) }})</span>
      </template>
      <template v-slot:item.fullname="{ item }">
        <label v-if="item.refs.owner && item.refs.owner.contact">{{ item.refs.owner.contact.firstname }} {{ item.refs.owner.contact.lastname }}</label>
      </template>
      <template v-slot:item.balance="{ item }">
        <v-btn v-if="item.refs.account" @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + item.refs.account.exercise + '/account/' + item.refs.account._id)" variant="text"><MoneyValue :value="item.refs.account.balance.current" /></v-btn>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/estate/' + item._id)" icon variant="text">
          <v-icon class="mr-2">mdi-eye</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>
    <div v-if="!readOnly">
      <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/estate/create')">{{ $t("form.add") }}</v-btn>
      <v-btn class="ml-2" v-if="estates.length > 0" @click="$refs.shares.open()">{{ $t('estate.shares.title') }}</v-btn>
      <v-btn class="ml-2" v-if="estates.length === 0" @click="$refs.import.open()">{{ $t('import.title') }}</v-btn>
      <ImportDialog ref="import" :condoid="condoid" @saved="getEstates" />
      <EstateSharesDialog ref="shares" :condoid="condoid" @saved="getEstates" />
    </div>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import EstateSharesDialog from '@/components/form/EstateSharesDialog.vue'
import ImportDialog from '@/components/form/ImportDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '../services/CondominiumService'
import UIService from '../services/UIService'

export default {
  name: 'Estates',
  components: {
    EstateSharesDialog,
    ImportDialog,
    MoneyValue
  },
  props: ['condoid', 'estatesetid', 'readOnly'],
  data: () => ({
    estates: [],
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      title: this.$t('estate.num'),
      key: 'num',
      sortable: true
    }, {
      title: this.$t('user.name'),
      key: 'fullname',
      sortable: true
    }, {
      title: this.$t('accounting.balance.title'),
      key: 'balance',
      sortable: true
    }, {
      title: this.$t('user.email'),
      key: 'refs.owner.contact.email',
      sortable: true
    }, {
      title: this.$t('user.mobile'),
      key: 'refs.owner.contact.mobile',
      sortable: true
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
      sortable: false
    }]
    this.getEstates()
  },
  computed: {
    ...mapStores(useCondoStore),
    missingShares () {
      return this.estates.filter(estate => !(Number(estate.fraction) > 0)).map(estate => estate.num).sort((a, b) => a - b)
    }
  },
  methods: {
    getEstates () {
      CondominiumService.getEstates(this.condoid, this.estatesetid).then(
        (estates) => {
          this.estates = estates
        },
        UIService.showRestError
      )
    },
    getEstateLink (estateid) {
      return '/condominium/' + this.condoid + '/estate/' + estateid
    }
  }
}
</script>
