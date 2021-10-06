<template>
  <v-flex xs12>
    <validation-observer tag="form" ref="obs_first" @submit.prevent="onSubmit">
      <v-card>
        <v-card-title>{{ $t('hoa.new.title') }}</v-card-title>

        <v-card-text>
          <div class="d-flex flex-wrap justify-space-between">
            <v-flex xs12>
              <validation-provider :name="$t('hoa.name')" autocomplete="username" rules="required" v-slot="{ errors }">
                <v-text-field v-model="form.name" :disabled="sending" :label="$t('hoa.name')"
                :error-messages="errors" required></v-text-field>
              </validation-provider>
            </v-flex>
            <v-flex xs6>
              <v-subheader>{{ $t("hoa.address") }}</v-subheader>
            </v-flex>
            <v-flex xs6>
              <v-btn raised @click="loadAddressFromProfile" >{{ $t("hoa.address_useprofile") }}</v-btn>
            </v-flex>
            <v-flex xs12>
              <Address :address="form.address" />
            </v-flex>
          </div>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('form.create') }}</v-btn>
        </v-card-actions>
      </v-card>
    </validation-observer>
  </v-flex>
</template>

<script>
import Address from '../../components/form/Address.vue'
import HOAService from '../../services/HOAService'
import UserService from '../../services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'HOACreate',
  components: {
    Address
  },
  data: () => ({
    form: {
      name: null,
      address: {}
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
