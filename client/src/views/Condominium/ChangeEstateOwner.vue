<template>
  <div>
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('estate.changeowner') }}</div>
          </md-card-header>

          <md-card-content>
            <div>
              <md-radio v-model="form.type" value="user">{{ $t('estate.registereduser') }}</md-radio>
              <md-radio v-model="form.type" value="guest">{{ $t('estate.guest') }}</md-radio>
            </div>
            <div v-if="form.type === 'user'">
              <ValidationProvider :name="$t('user.email')" rules="required|email" v-slot="{ errors }">
                <md-field :class="{ 'md-invalid': errors[0] }">
                  <label for="email">{{ $t('user.email') }}</label>
                  <md-input type="email" name="email" id="email" autocomplete="email" v-model="form.user.email" :disabled="sending" />
                  <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
                </md-field>
              </ValidationProvider>
            </div>
            <Contact v-if="form.type === 'guest'" :contact="form.guest.contact" />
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
    <md-dialog-confirm
      :md-active.sync="confirmdiag"
      :md-title="$t('form.update.title')"
      :md-content="$t('form.update.description')"
      :md-confirm-text="$t('form.yes')"
      :md-cancel-text="$t('form.no')"
      @md-confirm="onSubmitConfirmed" />
  </div>
</template>

<script>
import Contact from '../../components/form/Contact.vue'
import CondominiumService from '@/services/CondominiumService'
import config from '@/config'

export default {
  name: 'ChangeEstateOwner',
  components: {
    Contact
  },
  data: () => ({
    form: {
      type: 'user',
      user: {
        email: null
      },
      guest: {
        contact: {
          firstname: null,
          lastname: null,
          email: null,
          address: {
            country: config.DEFAULT_COUNTRY
          }
        }
      }
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    confirmdiag: false
  }),
  methods: {
    onSubmit () {
      this.confirmdiag = true
    },
    onSubmitConfirmed () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.changeEstateOwner(this.$route.params.condoid, this.$route.params.estateid, this.form).then(
        () => {
          this.$router.push('/condominium/' + this.$route.params.condoid + '/estate/' + this.$route.params.estateid)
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
