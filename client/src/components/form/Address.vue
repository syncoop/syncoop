<template>
  <div class="d-flex flex-wrap justify-space-between">
    <div class="w-100">
      <v-text-field v-model="address.street" :disabled="sending" :label="$t('address.street')"
      :rules="required($t('address.street'))"></v-text-field>
    </div>

    <div class="w-50">
      <v-text-field v-model="address.postalcode" :disabled="sending" :label="$t('address.postalcode')"
      :rules="required($t('address.postalcode'))"></v-text-field>
    </div>
    <div class="w-50">
      <v-text-field v-model="address.city" :disabled="sending" :label="$t('address.city')"
      :rules="required($t('address.city'))"></v-text-field>
    </div>

    <div class="w-50">
      <v-text-field v-model="address.state" :disabled="sending" :label="$t('address.state')"></v-text-field>
    </div>
    <div class="w-50">
      <v-select v-model="address.country" :disabled="sending" :label="$t('address.country')"
      :items="getCountries()" item-title="name" item-value="code" :rules="required($t('address.country'))"></v-select>
    </div>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useLangStore } from '@/store/lang'
import countries from 'i18n-iso-countries'

export default {
  name: 'Address',
  props: ['address', 'sending', 'optional'],
  computed: {
    ...mapStores(useLangStore)
  },
  methods: {
    required (label) {
      // An optional address can be left empty, but not incomplete
      const { street, postalcode, city } = this.address
      return this.optional && !street && !postalcode && !city ? [] : this.$rules('required', label)
    },
    getCountries () {
      return Object.entries(countries.getNames(this.langStore.language)).map(([code, name]) => ({ code, name }))
    }
  }
}
</script>
