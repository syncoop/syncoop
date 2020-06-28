<template>
  <div>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('condo.title') }}</div>
          </md-card-header>

          <md-card-content>
            <ValidationProvider :name="$t('condo.name')" rules="required" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="name">{{ $t('condo.name') }}</label>
                <md-input name="name" id="name" v-model="form.name" :disabled="sending" />
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary md-raised" :disabled="sending">{{ $t('form.update.button') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-snackbar :md-active.sync="showSuccess">{{ $t('form.updated') }}</md-snackbar>
        <md-snackbar :md-active.sync="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</md-snackbar>
      </form>
    </ValidationObserver>
    <md-button class="md-accent" @click="deldiag = true">{{ $t('form.delete.button') }}</md-button>
    <md-dialog-confirm
      :md-active.sync="deldiag"
      :md-title="$t('form.delete.title')"
      :md-content="$t('form.delete.description')"
      :md-confirm-text="$t('form.yes')"
      :md-cancel-text="$t('form.no')"
      @md-confirm="onDelete" />
  </div>
</template>

<script>
import CondominiumService from '../../services/CondominiumService'

export default {
  name: 'CondoProperties',
  props: ['condoid'],
  data: () => ({
    form: {
      name: null,
      users: []
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    deldiag: false
  }),
  mounted: function () {
    CondominiumService.getCondo(this.condoid).then(
      (condo) => {
        this.form = condo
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

      CondominiumService.updateCondo(this.condoid, this.form).then(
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
    },
    onDelete () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteCondo(this.condoid).then(
        () => {
          this.$router.push('/user/dashboard')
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
