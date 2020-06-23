<template>
  <div class="Register">
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('user.profile.title') }}</div>
          </md-card-header>

          <md-card-content>
            <md-field>
              <label for="username">{{ $t('user.username') }}</label>
              <md-input name="username" id="username" v-model="form.username" :disabled="sending" readonly />
            </md-field>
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

            <div class="md-subheader">{{ $t("address.title") }}</div>
            <Address :address="form.contact.address" />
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
import Address from '../../components/form/Address.vue'
import UserService from '../../services/UserService'

export default {
  name: 'UserProfile',
  components: {
    Address
  },
  data: () => ({
    form: {
      contact: {
        firstname: null,
        lastname: null,
        email: null,
        address: {}
      }
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    UserService.getProfile().then(
      (user) => {
        this.form = user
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

      UserService.updateProfile(this.form).then(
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
