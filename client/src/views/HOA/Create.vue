<template>
  <div class="md-layout">
    <ValidationObserver tag="form" ref="obs_first" @submit.prevent="onSubmit" class="md-layout-item md-size-50 md-small-size-100">
      <md-card>
        <md-card-header>
          <div class="md-title">{{ $t('hoa.new.title') }}</div>
        </md-card-header>

        <md-card-content>
          <ValidationProvider :name="$t('hoa.name')" rules="required" v-slot="{ errors }">
            <md-field :class="{ 'md-invalid': errors[0] }">
              <label for="name">{{ $t('hoa.name') }}</label>
              <md-input name="name" id="name" v-model="form.name" :disabled="sending" />
              <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
            </md-field>
          </ValidationProvider>
          <div class="md-layout md-gutter md-alignment-top-right">
            <md-button class="md-layout-item md-size-33 md-small-size-100 md-raised" @click="loadAddressFromProfile">{{ $t("hoa.address_useprofile") }}</md-button>
          </div>
          <div class="md-subheader">{{ $t("hoa.address") }}</div>
          <Address :address="form.address" />
        </md-card-content>

        <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

        <md-card-actions>
          <md-button type="submit" class="md-primary" :disabled="sending">{{ $t('form.create') }}</md-button>
        </md-card-actions>
      </md-card>
    </ValidationObserver>

    <md-snackbar :md-active.sync="showError">{{ $t('error.creation') }}<br />{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import Address from '../../components/form/Address.vue'
import HOAService from '../../services/HOAService'
import UserService from '../../services/UserService'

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
    showError: false,
    latestError: null,
    sending: false
  }),
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      HOAService.createHOA(this.form).then(
        (hoa) => {
          this.$router.push('/hoa/' + hoa._id + '/dashboard')
          this.sending = false
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    },
    loadAddressFromProfile () {
      UserService.getProfile().then(
        (user) => {
          this.form.address = user.contact.address
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    }
  }
}
</script>
