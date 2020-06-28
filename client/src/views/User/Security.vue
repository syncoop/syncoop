<template>
  <div class="Register">
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('user.security.changepassword') }}</div>
          </md-card-header>

          <md-card-content>
            <ValidationProvider :name="$t('user.security.currentpassword')" rules="required|min:4" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="password">{{ $t('user.security.currentpassword') }}</label>
                <md-input type="password" name="password" id="password" autocomplete="family-name" v-model="form.password" :disabled="sending" />
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>
            <ValidationProvider :name="$t('user.security.newpassword')" rules="required|min:4" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="newpassword">{{ $t('user.security.newpassword') }}</label>
                <md-input type="password" name="newpassword" id="newpassword" autocomplete="family-name" v-model="form.newpassword" :disabled="sending" />
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary" :disabled="sending">{{ $t('form.update.button') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-snackbar :md-active.sync="showSuccess">{{ $t('form.updated') }}</md-snackbar>
        <md-snackbar :md-active.sync="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</md-snackbar>
      </form>
    </ValidationObserver>
  </div>
</template>

<script>
import UserService from '../../services/UserService'

export default {
  name: 'Security',
  data: () => ({
    form: {
      password: null,
      newpassword: null
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  methods: {
    resetForm () {
      this.form.password = null
      this.form.newpassword = null
    },
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      UserService.updatePassword(this.form).then(
        () => {
          this.resetForm()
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
