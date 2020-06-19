<template>
  <div class="HOAProperties">
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('hoa.title') }}</div>
          </md-card-header>

          <md-card-content>
            <ValidationProvider :name="$t('hoa.name')" rules="required" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="name">{{ $t('hoa.name') }}</label>
                <md-input name="name" id="name" v-model="form.name" :disabled="sending" />
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>

            <div class="md-subheader">{{ $t("hoa.address") }}</div>
            <Address :address="form.address" />
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary" :disabled="sending">{{ $t('form.update') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-snackbar :md-active.sync="showSuccess">{{ $t('form.updated') }}</md-snackbar>
        <md-snackbar :md-active.sync="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</md-snackbar>
      </form>
    </ValidationObserver>
  </div>
</template>

<script>
import Address from './Address.vue'
import HOAService from '../services/HOAService'

export default {
  name: 'HOAProperties',
  components: {
    Address
  },
  props: ['hoaid'],
  data: () => ({
    form: {
      name: null,
      address: {},
      users: []
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    HOAService.getHOA(this.hoaid).then(
      (hoa) => {
        this.form = hoa
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      HOAService.updateHOA(this.hoaid, this.form).then(
        () => {
          this.showSuccess = true
          this.sending = false
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    }
  }
}
</script>
