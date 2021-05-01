<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('user.register') }}</v-card-title>

          <v-card-text>
            <div class="d-flex flex-wrap justify-space-between">
              <v-flex xs12>
                <validation-provider :name="$t('user.username')" autocomplete="username" rules="required|alpha|min:3" v-slot="{ errors }">
                  <v-text-field v-model="form.username" :disabled="sending" :label="$t('user.username')"
                  :error-messages="errors" required></v-text-field>
                </validation-provider>
              </v-flex>
              <v-flex xs12>
                <validation-provider v-slot="{ errors }" :name="$t('user.password')" rules="required|min:4">
                  <v-text-field v-model="form.password" autocomplete="password" :disabled="sending" :label="$t('user.password')"
                  :append-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append="showPassword = !showPassword"
                  :type="showPassword ? 'text' : 'password'" :error-messages="errors" required></v-text-field>
                </validation-provider>
              </v-flex>
              <v-flex xs6>
                <validation-provider :name="$t('user.firstname')" rules="required|alpha|min:2" v-slot="{ errors }">
                  <v-text-field v-model="form.contact.firstname" autocomplete="given-name" :disabled="sending" :label="$t('user.firstname')"
                  :error-messages="errors" required></v-text-field>
                </validation-provider>
              </v-flex>
              <v-flex xs6>
                <validation-provider :name="$t('user.lastname')" rules="required|alpha|min:2" v-slot="{ errors }">
                  <v-text-field v-model="form.contact.lastname" autocomplete="family-name" :disabled="sending" :label="$t('user.lastname')"
                  :error-messages="errors" required></v-text-field>
                </validation-provider>
              </v-flex>
              <v-flex xs12>
                <validation-provider :name="$t('user.email')" autocomplete="email" rules="required|email" v-slot="{ errors }">
                  <v-text-field v-model="form.contact.email" :disabled="sending" :label="$t('user.email')"
                  :error-messages="errors" required></v-text-field>
                </validation-provider>
              </v-flex>
            </div>
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('user.create') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showError">{{ $t('error.user.user_registration') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
  </v-flex>
</template>

<script>
export default {
  name: 'Register',
  data: () => ({
    form: {
      username: null,
      password: null,
      contact: {
        firstname: null,
        lastname: null,
        email: null
      }
    },
    showPassword: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  methods: {
    onSubmit () {
      this.showError = false
      this.sending = true

      this.$store.dispatch('auth/register', this.form).then(
        () => {
          this.$router.push('/login')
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
