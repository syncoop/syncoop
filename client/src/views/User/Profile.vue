<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('user.profile.title') }}</v-card-title>

          <v-card-text>
              <v-text-field v-model="form.username" :disabled="sending" :label="$t('user.username')" :readonly="!isAdminMode"></v-text-field>
              <v-select v-model="form.state" :items="userstates" item-text="label" item-value="value" v-if="isAdminMode" :label="$t('user.state')"></v-select>
              <v-select v-model="form.roles" :items="userroles" item-text="label" item-value="value" v-if="isAdminMode" :label="$t('user.roles')" multiple chips></v-select>
              <Contact :contact="form.contact" :sending="sending" />
              <v-subheader>{{ $t('user.notifications.title') }}</v-subheader>
              <v-container>
                <v-row>
                  <v-col class="text-start"></v-col>
                  <v-col class="text-start">{{ $t('user.notifications.enabled') }}</v-col>
                  <v-col class="text-start">{{ $t('user.notifications.email') }}</v-col>
                </v-row>
                <v-row v-for="notif in notifs" :key="notif">
                  <v-col>{{ $t('user.notifications.notif_' + notif) }}</v-col>
                  <v-col><v-checkbox v-model="form.notifications[notif].enabled" /></v-col>
                  <v-col><v-checkbox v-model="form.notifications[notif].email" :disabled="!form.notifications[notif].enabled" /></v-col>
                </v-row>
              </v-container>
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
  </v-flex>
</template>

<script>
import Contact from '../../components/form/Contact.vue'
import UserService from '../../services/UserService'

export default {
  name: 'UserProfile',
  components: {
    Contact
  },
  props: ['isAdminMode'],
  data: () => ({
    form: {
      contact: {
        firstname: null,
        lastname: null,
        email: null,
        address: {
          country: process.env.VUE_APP_DEFAULT_COUNTRY
        }
      },
      notifs: []
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    userroles: [],
    userstates: []
  }),
  mounted: function () {
    this.userroles = [
      { label: this.$t('user.role_user'), value: 'ROLE_USER' },
      { label: this.$t('user.role_admin'), value: 'ROLE_ADMIN' }
    ]
    this.userstates = [
      { label: this.$t('user.state_active'), value: 'active' },
      { label: this.$t('user.state_unconfirmed'), value: 'unconfirmed' },
      { label: this.$t('user.state_blocked'), value: 'blocked' }
    ]
    this.notifs = ['document', 'message', 'other']

    UserService.getProfile(this.$route.params.userid).then(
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

      UserService.updateProfile(this.form, this.$route.params.userid).then(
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
