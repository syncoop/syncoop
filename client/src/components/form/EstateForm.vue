<template>
  <div>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('estate.title') }}</div>
          </md-card-header>

          <md-card-content>
            <Estate :estate="form" />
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
import Estate from './Estate.vue'
import CondominiumService from '../../services/CondominiumService'

export default {
  name: 'EstateProperties',
  components: {
    Estate
  },
  props: ['condoid', 'estateid'],
  data: () => ({
    form: {
      type: null,
      address: {}
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    CondominiumService.getEstate(this.condoid, this.estateid).then(
      (estate) => {
        this.form = estate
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

      CondominiumService.updateEstate(this.condoid, this.estateid, this.form).then(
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
