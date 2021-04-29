<template>
  <md-content>
    <div class="md-layout md-gutter">
      <div class="md-layout-item md-small-size-100">
        <ValidationProvider :name="$t('user.firstname')" rules="required|min:2" v-slot="{ errors }">
          <md-field :class="{ 'md-invalid': errors[0] }">
            <label for="first-name">{{ $t('user.firstname') }}</label>
            <md-input name="first-name" id="first-name" autocomplete="given-name" v-model="contact.firstname" :disabled="sending" />
            <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
          </md-field>
        </ValidationProvider>
      </div>

      <div class="md-layout-item md-small-size-100">
        <ValidationProvider :name="$t('user.lastname')" rules="required|min:2" v-slot="{ errors }">
          <md-field :class="{ 'md-invalid': errors[0] }">
            <label for="last-name">{{ $t('user.lastname') }}</label>
            <md-input name="last-name" id="last-name" autocomplete="family-name" v-model="contact.lastname" :disabled="sending" />
            <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
          </md-field>
        </ValidationProvider>
      </div>
    </div>

    <ValidationProvider :name="$t('user.email')" rules="required|email" v-slot="{ errors }">
      <md-field :class="{ 'md-invalid': errors[0] }">
        <label for="email">{{ $t('user.email') }}</label>
        <md-input type="email" name="email" id="email" autocomplete="email" v-model="contact.email" :disabled="sending" />
        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
      </md-field>
    </ValidationProvider>

    <div class="md-subheader">{{ $t("address.title") }}</div>
    <Address :address="contact.address" />
  </md-content>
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
