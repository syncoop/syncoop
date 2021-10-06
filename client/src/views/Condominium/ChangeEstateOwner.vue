<template>
  <div>
    <UserOrGuestSelection :title="$t('estate.changeowner')" :btn_update="$t('form.update.button')" :confirmation="true" :sending="sending" @onSubmitConfirmed="onSubmitConfirmed" />
    <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
  </div>
</template>

<script>
import UserOrGuestSelection from '../../components/form/UserOrGuestSelection.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'ChangeEstateOwner',
  components: {
    UserOrGuestSelection
  },
  data: () => ({
    showSuccess: false,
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
          UIService.showRestError(error, this.$t('error.form.update'))
          this.sending = false
        }
      )
    }
  }
}
</script>
