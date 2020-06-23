<template>
  <div>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('user.login') }}</div>
          </md-card-header>

          <md-card-content>
            <div class="md-layout md-gutter">
              <div class="md-layout-item md-small-size-100">
                <ValidationProvider :name="$t('user.username')" rules="required|alpha" v-slot="{ errors }">
                  <md-field :class="{ 'md-invalid': errors[0] }">
                    <label for="username">{{ $t('user.username') }}</label>
                    <md-input name="username" id="username" v-model="form.username" :disabled="sending" />
                    <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                  </md-field>
                </ValidationProvider>
              </div>

              <div class="md-layout-item md-small-size-100">
                <ValidationProvider :name="$t('user.password')" rules="required" v-slot="{ errors }">
                  <md-field :class="{ 'md-invalid': errors[0] }">
                    <label for="password">{{ $t('user.password') }}</label>
                    <md-input type="password" name="password" id="password" autocomplete="family-name" v-model="form.password" :disabled="sending" />
                    <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                  </md-field>
                </ValidationProvider>
              </div>
            </div>
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary" :disabled="sending">{{ $t('user.login') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-snackbar :md-active.sync="showError">{{ $t('error.user.authentication') }}<br />{{ latestError }}</md-snackbar>
      </form>
    </ValidationObserver>
  </div>
</template>

<script>
export default {
  data: () => ({
    form: {
      username: null,
      password: null
    },
    showError: false,
    latestError: null,
    sending: false
  }),
  computed: {
    loggedIn () {
      return this.$store.state.auth.status.loggedIn
    }
  },
  created () {
    if (this.loggedIn) {
      this.$router.push('/user/dashboard')
    }
  },
  methods: {
    onSubmit () {
      this.showError = false
      this.sending = true

      this.$store.dispatch('auth/login', this.form).then(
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
