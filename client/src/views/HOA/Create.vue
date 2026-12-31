<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('hoa.new.title') }}</v-card-title>

        <v-card-text>
          <div>
            <div class="w-100">
              <v-text-field autocomplete="organization" v-model="form.name" :disabled="sending" :label="$t('hoa.name')"
              :rules="$rules('required', $t('hoa.name'))" required></v-text-field>
            </div>
            <OrganisationProfile v-model="form" :disabled="sending" creating />
            <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-4">
              <span class="text-medium-emphasis">{{ $t('hoa.address') }}</span>
              <ProfileAddress :disabled="sending" @load="form.address = $event" />
            </div>
            <div class="w-100">
              <Address :address="form.address" />
            </div>
          </div>
          <LegalAcceptance v-model="form.processing" name="processing" :links="['processing']" :disabled="sending" />
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.create') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
  </div>
</template>

<script>
import Address from '../../components/form/Address.vue'
import ProfileAddress from '@/components/form/ProfileAddress.vue'
import OrganisationProfile from '@/components/form/OrganisationProfile.vue'
import LegalAcceptance from '@/components/LegalAcceptance.vue'
import HOAService from '../../services/HOAService'
import UIService from '@/services/UIService'

export default {
  name: 'HOACreate',
  components: {
    Address,
    OrganisationProfile,
    LegalAcceptance,
    ProfileAddress
  },
  data: () => ({
    form: {
      name: null,
      address: {},
      processing: undefined
    },
    sending: false
  }),
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      HOAService.createHOA(this.form).then(
        (hoa) => {
          this.$router.push('/hoa/' + hoa._id + '/dashboard')
          this.sending = false
        },
        error => {
          UIService.showRestError(error, this.$t('error.creation'))
          this.sending = false
        }
      )
    }
  }
}
</script>
