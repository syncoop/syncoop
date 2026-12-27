<template>
  <div class="w-100">
    <div class="field-grid">
    <div>
      <v-text-field v-model="contact.firstname" autocomplete="given-name" :disabled="sending" :label="$t('user.firstname')"
      :rules="$rules('required|alpha|min:2', $t('user.firstname'))" required></v-text-field>
    </div>
    <div>
      <v-text-field v-model="contact.lastname" autocomplete="family-name" :disabled="sending" :label="$t('user.lastname')"
      :rules="$rules('required|alpha|min:2', $t('user.lastname'))" required></v-text-field>
    </div>
    <div class="w-100">
      <v-text-field autocomplete="email" v-model="contact.email" :disabled="sending" :label="$t('user.email')"
      :rules="$rules('required|email', $t('user.email'))" required></v-text-field>
    </div>
    <div class="w-100">
      <v-text-field v-model="contact.mobile" type="tel" autocomplete="tel" :disabled="sending" :label="$t('user.mobile')" :hint="$t('user.mobile_help')" persistent-hint
      :rules="$rules('phone', $t('user.mobile'))"></v-text-field>
    </div>
    </div>

    <v-list-subheader>{{ $t("address.title") }}</v-list-subheader>
    <Address :address="contact.address" :sending="sending" :optional="optionalAddress" />
  </div>
</template>
<script>
import Address from '../../components/form/Address.vue'

export default {
  name: 'Contact',
  props: ['contact', 'sending', 'optionalAddress'],
  components: {
    Address
  }
}
</script>
