<template>
  <v-flex xs12>
    <v-flex xs6>
      <validation-provider :name="$t('user.firstname')" rules="required|alpha|min:2" v-slot="{ errors }">
        <v-text-field v-model="contact.firstname" autocomplete="given-name" :disabled="sending" :label="$t('user.firstname')"
        :error-messages="errors" required></v-text-field>
      </validation-provider>
    </v-flex>
    <v-flex xs6>
      <validation-provider :name="$t('user.lastname')" rules="required|alpha|min:2" v-slot="{ errors }">
        <v-text-field v-model="contact.lastname" autocomplete="family-name" :disabled="sending" :label="$t('user.lastname')"
        :error-messages="errors" required></v-text-field>
      </validation-provider>
    </v-flex>
    <v-flex xs12>
      <validation-provider :name="$t('user.email')" autocomplete="email" rules="required|email" v-slot="{ errors }">
        <v-text-field v-model="contact.email" :disabled="sending" :label="$t('user.email')"
        :error-messages="errors" required></v-text-field>
      </validation-provider>
    </v-flex>

    <v-subheader>{{ $t("address.title") }}</v-subheader>
    <Address :address="contact.address" :sending="sending" />
  </v-flex>
</template>
<script>
import Address from '../../components/form/Address.vue'

export default {
  name: 'Contact',
  props: ['contact', 'sending'],
  components: {
    Address
  }
}
</script>
