<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('user.profile.title') }}</v-card-title>

        <v-card-text>
            <v-alert v-if="emailpending" type="info" variant="tonal" class="mb-4">{{ $t('user.newemail.pending', { email: emailpending }) }}</v-alert>
            <v-text-field v-model="form.username" :disabled="sending" :label="$t('user.username')" :readonly="!isAdminMode"></v-text-field>
            <v-select v-model="form.state" :items="userstates" item-title="label" item-value="value" v-if="isAdminMode" :label="$t('user.state')"></v-select>
            <v-select v-model="form.roles" :items="userroles" item-title="label" item-value="value" v-if="isAdminMode" :label="$t('user.roles')" multiple chips></v-select>
            <Contact v-if="form.username" :contact="form.contact" :sending="sending" :optional-address="isAdminMode" />
            <v-list-subheader>{{ $t('user.notifications.title') }}</v-list-subheader>
            <template v-if="form.notifications">
              <p class="mb-3 text-body-small">{{ $t('user.notifications.help') }}</p>
              <details v-for="(keys, group) in visibleNotifs" :key="group" :open="group === 'general'" class="mb-2">
                <summary class="py-2 cursor-pointer font-weight-medium">{{ $t('user.notifications.' + group) }}</summary>
                <p v-if="group === 'agency'" class="text-body-small mb-2">{{ $t('user.notifications.agencyHelp') }}</p>
                <v-table density="compact">
                  <thead><tr>
                    <th scope="col" class="px-1 text-start">{{ $t('user.notifications.topic') }}</th>
                    <th v-for="channel in ['enabled', 'email']" :key="channel" scope="col" class="text-center px-1 notification-channel">{{ $t('user.notifications.' + channel) }}</th>
                  </tr></thead>
                  <tbody>
                    <tr v-for="key in keys" :key="key">
                      <th scope="row" class="px-1 text-start">{{ $t('user.notifications.notif_' + key) }}</th>
                      <td v-for="channel in ['enabled', 'email']" :key="channel" class="px-1 text-center">
                        <span v-if="(key === 'support' && channel === 'email') || (group === 'agency' && channel === 'enabled')">—</span>
                        <v-checkbox-btn v-else v-model="form.notifications[key][channel]" class="justify-center"
                          :aria-label="[$t('user.notifications.notif_' + key), $t('user.notifications.' + channel)].join(' · ')"
                          :disabled="sending || (channel === 'email' && !form.notifications[key].enabled)" />
                      </td>
                    </tr>
                  </tbody>
                </v-table>
              </details>
            </template>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.update.button') }}</v-btn>
          <v-btn v-if="isAdminMode && form.twofactor?.enabled" :disabled="sending" variant="text" @click="resetTwoFactor">{{ $t('twofactor.reset') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <ProofDialog ref="proof" />
  </div>
</template>

<script>
import config from '@/config'
import Contact from '../../components/form/Contact.vue'
import ProofDialog from '@/components/ProofDialog.vue'
import UserService from '../../services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'UserProfile',
  components: {
    Contact,
    ProofDialog
  },
  props: ['isAdminMode'],
  data: () => ({
    form: {
      contact: {
        firstname: null,
        lastname: null,
        email: null,
        address: {
          country: config.VITE_DEFAULT_COUNTRY
        }
      }
    },
    notifs: {
      general: ['document', 'message', 'signature', 'support', 'other'],
      life: ['assembly', 'vote', 'event', 'poll', 'matter', 'comment'],
      money: ['call', 'rent', 'aid', 'review', 'invoice', 'payment', 'paymentError'],
      services: ['bank', 'plan', 'rates', 'calendar', 'drive', 'meter', 'mail'],
      agency: ['agencyMessages', 'agencyDocuments', 'agencyReports', 'agencyVisits', 'agencyReminders']
    },
    showSuccess: false,
    email: undefined, // The current one
    emailpending: undefined,
    sending: false,
    userroles: [],
    userstates: []
  }),
  computed: {
    visibleNotifs () {
      return Object.fromEntries(Object.entries(this.notifs).filter(([, keys]) => keys.every(key => this.form.notifications[key])))
    }
  },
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

    UserService.getProfile(this.$route.params.userid).then(
      (user) => {
        this.form = user
        this.email = user.contact.email
        user.contact.address ??= {}
        user.contact.address.country ||= config.VITE_DEFAULT_COUNTRY
      },
      UIService.showRestError
    )
  },
  methods: {
    /** The user lost their phone and their recovery codes. */
    async resetTwoFactor () {
      this.sending = true
      try {
        await UserService.resetTwoFactor(this.$route.params.userid)
        this.form.twofactor = undefined
        this.showSuccess = true
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    saved ({ emailpending }) {
      this.showSuccess = true
      this.emailpending = emailpending
    },
    async onSubmit () {
      this.showSuccess = false
      this.sending = true
      try {
        if (!this.isAdminMode && this.form.contact.email?.trim().toLowerCase() !== this.email) {
          // The email address opens the account: the user shows who they are
          this.$refs.proof.open({
            title: this.$t('user.newemail.title'), text: this.$t('user.newemail.proof', { email: this.form.contact.email }), security: await UserService.call('get', 'security'), save: proof => UserService.updateProfile({ ...this.form, proof }), saved: this.saved
          })
        } else {
          this.saved(await UserService.updateProfile(this.form, this.$route.params.userid))
        }
      } catch (error) {
        UIService.showRestError(error, this.$t('error.form.update'))
      }
      this.sending = false
    }
  }
}
</script>

<style scoped>
.notification-channel {
  width: 5rem;
  min-width: 4rem;
}
</style>
