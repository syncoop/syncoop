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
            <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-4">
              <span class="text-medium-emphasis">{{ $t('hoa.address') }}</span>
              <v-btn variant="text" color="primary" class="text-wrap" height="auto" min-height="36" @click="loadAddressFromProfile">{{ $t('hoa.address_useprofile') }}</v-btn>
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
import LegalAcceptance from '@/components/LegalAcceptance.vue'
import HOAService from '../../services/HOAService'
import UserService from '../../services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'HOACreate',
  components: {
    Address,
    LegalAcceptance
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
    },
    loadAddressFromProfile () {
      UserService.getProfile().then(
        (user) => {
          this.form.address = user.contact.address
        },
        UIService.showRestError
      )
    }
  }
}
</script>
