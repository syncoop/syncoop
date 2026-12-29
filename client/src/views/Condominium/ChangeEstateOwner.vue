<template>
  <div>
    <v-alert v-if="settled" type="success" variant="tonal">
      <p class="mb-4">{{ $t('sale.settled', { account: settled.account }) }}</p>
      <v-btn color="primary" @click="leave">{{ $t('sale.back') }}</v-btn>
    </v-alert>
    <UserOrGuestSelection v-else :title="$t('estate.changeowner')" :btn_update="$t('form.update.button')" :confirmation="true" :sending="sending" @onSubmitConfirmed="onSubmitConfirmed">
      <template v-if="!condoStore.isSCI">
        <v-select v-if="lots.length" v-model="selected" :items="lots" item-value="_id" :item-title="lotLabel" multiple chips
          :disabled="sending" :label="$t('estate.shares.transfer')" :rules="[value => value.length > 0 || $t('estate.shares.transfer')]" />
        <p v-if="lots.length" class="mb-4">{{ $t('estate.shares.selected', { count: selected.length, sum: total }) }}</p>
        <DateField v-model="date" :label="$t('sale.owner_date')" :disabled="sending" :rules="$rules('required', $t('sale.owner_date'))" />
        <v-checkbox v-model="settle" :label="$t('sale.settle')" :hint="$t('sale.settle_help')" persistent-hint :disabled="sending"></v-checkbox>
      </template>
    </UserOrGuestSelection>
    <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
  </div>
</template>

<script>
import { getSum } from '@/utils/shares'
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
    selected: [],
    lots: [],
    settled: undefined,
    showSuccess: false,
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    total () {
      return getSum(this.lots.filter(row => this.selected.includes(row._id)))
    }
  },
  async mounted () {
    if (this.condoStore.isSCI) return
    this.sending = true
    try {
      const rows = await CondominiumService.getEstates(this.$route.params.condoid)
      const current = rows.find(row => row._id === this.$route.params.estateid)
      const ids = String(this.$route.query.lots || current._id).split(',')
      this.lots = rows.filter(row => ids.includes(row._id) || (current.group && row.group === current.group))
      this.selected = this.lots.filter(row => ids.includes(row._id)).map(row => row._id)
      this.sending = false
    } catch (error) {
      UIService.showRestError(error)
    }
  },
  methods: {
    lotLabel (row) {
      return row.num + (row.type ? ' - ' + this.$t('estate.type_' + row.type) : '')
    },
    leave () {
      this.$router.push('/condominium/' + this.$route.params.condoid + '/estate/' + this.$route.params.estateid)
    },
    onSubmitConfirmed (form) {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.changeEstateOwner(this.$route.params.condoid, this.selected[0] || this.$route.params.estateid, this.condoStore.isSCI ? form : { ...form, estateids: this.selected, date: this.date, settle: this.settle }).then(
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
