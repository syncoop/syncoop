<template>
  <div>
    <v-alert v-if="settled" type="success" variant="tonal">
      <p class="mb-4">{{ $t('sale.settled', { account: settled.account }) }}</p>
      <v-btn color="primary" @click="leave">{{ $t('sale.back') }}</v-btn>
    </v-alert>
    <UserOrGuestSelection v-else :title="$t('estate.changeowner')" :btn_update="$t('form.update.button')" :confirmation="true" :sending="sending" @onSubmitConfirmed="onSubmitConfirmed">
      <template v-if="!condoStore.isSCI">
        <DateField v-model="date" :label="$t('sale.owner_date')" :disabled="sending" :rules="$rules('required', $t('sale.owner_date'))" />
        <v-checkbox v-model="settle" :label="$t('sale.settle')" :hint="$t('sale.settle_help')" persistent-hint :disabled="sending"></v-checkbox>
      </template>
    </UserOrGuestSelection>
    <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import DateField from '../../components/form/DateField.vue'
import UserOrGuestSelection from '../../components/form/UserOrGuestSelection.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'ChangeEstateOwner',
  components: {
    DateField,
    UserOrGuestSelection
  },
  data: () => ({
    date: new Date().toISOString(),
    settle: true,
    settled: undefined,
    showSuccess: false,
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  methods: {
    leave () {
      this.$router.push('/condominium/' + this.$route.params.condoid + '/estate/' + this.$route.params.estateid)
    },
    onSubmitConfirmed (form) {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.changeEstateOwner(this.$route.params.condoid, this.$route.params.estateid, this.condoStore.isSCI ? form : { ...form, date: this.date, settle: this.settle }).then(
        ({ settled }) => {
          this.settled = settled
          if (!settled) {
            this.leave()
          }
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
