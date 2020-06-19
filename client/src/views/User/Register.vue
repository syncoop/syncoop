<template>
  <div class="Register">
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('user.register') }}</div>
          </md-card-header>

          <md-card-content>
            <div class="md-layout md-gutter">
              <div class="md-layout-item md-small-size-100">
                <ValidationProvider :name="$t('user.username')" rules="required|alpha|min:3" v-slot="{ errors }">
                  <md-field :class="{ 'md-invalid': errors[0] }">
                    <label for="username">{{ $t('user.username') }}</label>
                    <md-input name="username" id="username" v-model="form.username" :disabled="sending" />
                    <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                  </md-field>
                </ValidationProvider>
              </div>

              <div class="md-layout-item md-small-size-100">
                <ValidationProvider :name="$t('user.password')" rules="required|min:4" v-slot="{ errors }">
                  <md-field :class="{ 'md-invalid': errors[0] }">
                    <label for="password">{{ $t('user.password') }}</label>
                    <md-input type="password" name="password" id="password" autocomplete="family-name" v-model="form.password" :disabled="sending" />
                    <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                  </md-field>
                </ValidationProvider>
              </div>
            </div>
            <div class="md-layout md-gutter">
              <div class="md-layout-item md-small-size-100">
                <ValidationProvider :name="$t('user.firstname')" rules="required|min:2" v-slot="{ errors }">
                  <md-field :class="{ 'md-invalid': errors[0] }">
                    <label for="first-name">{{ $t('user.firstname') }}</label>
                    <md-input name="first-name" id="first-name" autocomplete="given-name" v-model="form.contact.firstname" :disabled="sending" />
                    <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                  </md-field>
                </ValidationProvider>
              </div>

              <div class="md-layout-item md-small-size-100">
                <ValidationProvider :name="$t('user.lastname')" rules="required|min:2" v-slot="{ errors }">
                  <md-field :class="{ 'md-invalid': errors[0] }">
                    <label for="last-name">{{ $t('user.lastname') }}</label>
                    <md-input name="last-name" id="last-name" autocomplete="family-name" v-model="form.contact.lastname" :disabled="sending" />
                    <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                  </md-field>
                </ValidationProvider>
              </div>
            </div>

            <ValidationProvider :name="$t('user.email')" rules="required|email" v-slot="{ errors }">
              <md-field :class="{ 'md-invalid': errors[0] }">
                <label for="email">{{ $t('user.email') }}</label>
                <md-input type="email" name="email" id="email" autocomplete="email" v-model="form.contact.email" :disabled="sending" />
                <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
              </md-field>
            </ValidationProvider>
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary" :disabled="sending">{{ $t('user.create') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-snackbar :md-active.sync="showError">{{ $t('error.user_registration') }}<br />{{ latestError }}</md-snackbar>
      </form>
    </ValidationObserver>
  </div>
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
