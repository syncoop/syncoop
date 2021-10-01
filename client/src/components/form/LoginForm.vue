<template>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card class="d-flex flex-column">
          <v-card-title>{{ $t('user.login') }}</v-card-title>

          <v-card-text class="d-flex flex-column">
            <validation-provider v-slot="{ errors }" :name="$t('user.username')" rules="required">
              <v-text-field v-model="form.username" :disabled="sending" :label="$t('user.username')"
              :error-messages="errors" required></v-text-field>
            </validation-provider>
            <validation-provider v-slot="{ errors }" :name="$t('user.password')" rules="required">
              <v-text-field v-model="form.password" :disabled="sending" :label="$t('user.password')"
              :append-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append="showPassword = !showPassword"
              :type="showPassword ? 'text' : 'password'" :error-messages="errors" required></v-text-field>
            </validation-provider>
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('user.login') }}</v-btn>
            <v-spacer></v-spacer>
            <v-btn @click="$router.push('/lostpassword')" text>{{ $t('user.security.lostpassword') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showError">{{ $t('error.user.authentication') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
</template>

<script>
export default {
  data: () => ({
    form: {
      username: null,
      password: null
    },
    showPassword: false,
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
