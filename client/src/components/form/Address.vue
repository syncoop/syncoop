<template>
  <div class="d-flex flex-wrap justify-space-between">
    <v-flex xs12>
      <validation-provider :name="$t('address.street')" rules="required" v-slot="{ errors }">
        <v-text-field v-model="address.street" :disabled="sending" :label="$t('address.street')"
        :error-messages="errors" required></v-text-field>
      </validation-provider>
    </v-flex>

    <v-flex xs6>
      <validation-provider :name="$t('address.postalcode')" rules="required" v-slot="{ errors }">
        <v-text-field v-model="address.postalcode" :disabled="sending" :label="$t('address.postalcode')"
        :error-messages="errors" required></v-text-field>
      </validation-provider>
    </v-flex>
    <v-flex xs6>
      <validation-provider :name="$t('address.city')" rules="required" v-slot="{ errors }">
        <v-text-field v-model="address.city" :disabled="sending" :label="$t('address.city')"
        :error-messages="errors" required></v-text-field>
      </validation-provider>
    </v-flex>

    <v-flex xs6>
      <validation-provider :name="$t('address.state')" rules="" v-slot="{ errors }">
        <v-text-field v-model="address.state" :disabled="sending" :label="$t('address.state')"
        :error-messages="errors"></v-text-field>
      </validation-provider>
    </v-flex>
    <v-flex xs6>
      <validation-provider :name="$t('address.country')" rules="required" v-slot="{ errors }">
      <v-select v-model="address.country" :disabled="sending" :label="$t('address.country')"
        :items="getCountries()" item-text="[1]" item-value="[0]" :error-messages="errors"></v-select>
      </validation-provider>
    </v-flex>
  </div>
</template>

<script>
import countries from 'i18n-iso-countries'

export default {
  name: 'Address',
  props: ['address', 'sending'],
  methods: {
    getCountries () {
      return Object.entries(countries.getNames(this.$store.state.lang.language))
    }
  }
}
</script>
