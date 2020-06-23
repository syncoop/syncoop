<template>
  <div>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('estateset.title') }}</div>
          </md-card-header>

          <md-card-content>
            <Estateset :estateset="form" />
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
import Estateset from './Estateset.vue'
import CondominiumService from '../../services/CondominiumService'

export default {
  name: 'EstatesetProperties',
  components: {
    Estateset
  },
  props: ['condoid', 'estatesetid'],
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
    CondominiumService.getEstateset(this.condoid, this.estatesetid).then(
      (estateset) => {
        this.form = estateset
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

      CondominiumService.updateEstateset(this.condoid, this.estatesetid, this.form).then(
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
