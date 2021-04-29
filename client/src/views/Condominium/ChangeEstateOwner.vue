<template>
  <div>
    <UserOrGuestSelection :title="$t('estate.changeowner')" :btn_update="$t('form.update.button')" :confirmation="true" :sending="sending" @onSubmitConfirmed="onSubmitConfirmed" />
    <md-snackbar :md-active.sync="showSuccess">{{ $t('form.updated') }}</md-snackbar>
    <md-snackbar :md-active.sync="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import UserOrGuestSelection from '../../components/form/UserOrGuestSelection.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'ChangeEstateOwner',
  components: {
    UserOrGuestSelection
  },
  data: () => ({
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  methods: {
    onSubmitConfirmed (form) {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.changeEstateOwner(this.$route.params.condoid, this.$route.params.estateid, form).then(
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
