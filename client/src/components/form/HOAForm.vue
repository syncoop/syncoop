<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('hoa.title') }}</v-card-title>

        <v-card-text>
          <v-alert v-if="form.owner && !isAccepted" type="warning" variant="tonal" class="mb-4">
            {{ $t('legal.processing_missing') }}
            <LegalAcceptance v-if="isOwner" v-model="processing" name="processing" :links="['processing']" optional />
            <v-btn v-if="isOwner" color="primary" :disabled="!processing || sending" @click="accept">{{ $t('legal.accept') }}</v-btn>
          </v-alert>
          <p v-else-if="form.processing" class="mb-4">
            {{ $t('legal.processing_accepted', { version: $date(form.processing.version), date: $date(form.processing.date) }) }}
            <router-link to="/processing" target="_blank">{{ $t('legal.read') }}</router-link>
          </p>
          <v-text-field v-model="form.name" :disabled="sending || !isOwner" :label="$t('hoa.name')"
            :rules="$rules('required', $t('hoa.name'))" required></v-text-field>

          <v-select v-model="form.profile" :disabled="sending || !isOwner" :label="$t('hoa.profile')" :items="profiles" @update:model-value="value => { if (value !== 'professional') delete form.siren }" />
          <v-text-field v-if="form.profile === 'professional'" v-model.trim="form.siren" :disabled="sending || !isOwner" label="SIREN" inputmode="numeric" maxlength="9" :rules="[value => /^\d{9}$/.test(value) || $t('hoa.siren_help')]" required />
          <v-select v-model="form.language" :disabled="sending || !isOwner" :label="$t('hoa.language')" :items="languages" item-title="label" item-value="value" :hint="$t('hoa.language_help')" persistent-hint></v-select>

          <v-list-subheader>{{ $t("hoa.address") }}</v-list-subheader>
          <Address :address="form.address" :sending="sending || !isOwner" />
          <v-switch v-if="isOwner" :model-value="!!form.twofactor" color="primary" :disabled="sending" :label="$t('twofactor.required')" :hint="$t('twofactor.required_help')" persistent-hint @update:model-value="requireTwoFactor"></v-switch>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions v-if="isOwner">
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <LookForm v-if="isOwner" :hoa="form" @change="form.look = organisation.look = $event" />
    <GenericDeleteButton v-if="isOwner" @delete="onDelete" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import config from '@/config'
import { useAuthStore } from '@/store/auth'
import Address from './Address.vue'
import LegalAcceptance from '@/components/LegalAcceptance.vue'
import { versions } from '@/plugins/legal'
import GenericDeleteButton from './GenericDeleteButton.vue'
import LookForm from './LookForm.vue'
import HOAService from '../../services/HOAService'
import UIService from '@/services/UIService'

export default {
  name: 'HOAProperties',
  components: {
    Address,
    GenericDeleteButton,
    LegalAcceptance,
    LookForm
  },
  props: ['hoaid'],
  inject: ['organisation'],
  data: () => ({
    form: {
      name: null,
      address: {
        country: config.VITE_DEFAULT_COUNTRY
      }
    },
    languages: [{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }],
    processing: undefined,
    showSuccess: false,
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore),
    profiles () {
      return ['unspecified', 'personal', 'professional', 'volunteer', 'cooperative', 'other'].map(value => ({ value, title: this.$t('hoa.profiles.' + value) }))
    },
    isAccepted () {
      return this.form.processing?.version === versions.processing
    },
    // The other managers can only read the properties
    isOwner () {
      return !!this.form.owner && this.form.owner === this.authStore.user?._id
    }
  },
  mounted: function () {
    this.form = JSON.parse(JSON.stringify(this.organisation))
    this.form.profile ||= this.form.personal ? 'personal' : 'unspecified'
  },
  methods: {
    async accept () {
      this.sending = true
      try {
        await HOAService.acceptProcessing(this.hoaid, this.processing)
        this.form.processing = { version: this.processing, date: new Date().toISOString() }
        this.organisation.processing = this.form.processing
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    async requireTwoFactor (required) {
      this.sending = true
      const previous = this.form.twofactor
      this.form.twofactor = required
      try {
        await HOAService.requireTwoFactor(this.hoaid, required)
        this.organisation.twofactor = required
        this.showSuccess = true
      } catch (error) {
        this.form.twofactor = previous
        UIService.showRestError(error)
      }
      this.sending = false
    },
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      HOAService.updateHOA(this.hoaid, this.form).then(
        () => {
          if (this.organisation?._id === this.hoaid) {
            Object.assign(this.organisation, JSON.parse(JSON.stringify(this.form)))
            if (this.form.profile !== 'professional') delete this.organisation.siren
          }
          this.showSuccess = true
          this.sending = false
        },
        error => {
          UIService.showRestError(error, this.$t('error.form.update'))
          this.sending = false
        }
      )
    },
    onDelete () {
      this.showSuccess = false
      this.sending = true

      HOAService.deleteHOA(this.hoaid).then(
        () => {
          this.$router.push('/user/dashboard')
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    }
  }
}
</script>
