<template>
  <div>
    <h3 class="text-headline-large mb-4">{{ $t('cashbook.title') }}</h3>
    <p class="mb-4">{{ $t('cashbook.help') }}</p>
    <v-select v-if="exercises.length > 1" v-model="exerciseid" :items="exercises" item-title="label" item-value="_id" :label="$t('sale.year')" max-width="400"></v-select>
    <div v-if="condoStore.hasWritePermission" class="mb-6">
      <div class="d-flex flex-wrap ga-2 mb-2">
        <v-btn color="primary" @click="receive">{{ $t('cashbook.receive') }}</v-btn>
        <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/expense/create')">{{ $t('cashbook.spend') }}</v-btn>
        <v-btn variant="outlined" :disabled="!book" :loading="sending" @click="generate">{{ $t('cashbook.generate') }}</v-btn>
      </div>
      <p class="text-medium-emphasis">{{ $t('cashbook.pay_help') }}</p>
    </div>
    <CashBook v-if="book" :book="book" />
    <FormDialog ref="dialog" />
    <v-snackbar v-model="generated">{{ $t('cashbook.generated') }}</v-snackbar>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CashBook from '@/components/books/CashBook.vue'
import FormDialog from '@/components/FormDialog.vue'
import CondominiumService from '@/services/CondominiumService'
import FundingService from '@/services/FundingService'
import UIService from '@/services/UIService'

export default {
  name: 'CashBookPage',
  components: {
    CashBook,
    FormDialog
  },
  data: () => ({
    exercises: [],
    exerciseid: undefined,
    estates: [],
    book: undefined,
    sending: false,
    generated: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    condoid () {
      return this.$route.params.condoid
    }
  },
  watch: {
    exerciseid () {
      this.load()
    }
  },
  mounted: async function () {
    try {
      [this.exercises, this.estates] = await Promise.all([CondominiumService.getAccountingExercises(this.condoid), CondominiumService.getEstates(this.condoid, undefined, true)])
      const today = new Date().toISOString()
      const current = this.exercises.find(({ fromdate, todate }) => fromdate <= today && todate >= today) || this.exercises[0]
      this.exerciseid = this.$route.params.exerciseid || current?._id
    } catch (error) {
      UIService.showRestError(error)
    }
  },
  methods: {
    async load () {
      try {
        this.book = await FundingService.getCashBook(this.condoid, this.exerciseid)
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    receive () {
      this.$refs.dialog.open({
        title: this.$t('cashbook.receive'),
        fields: ({ from }) => [
          { key: 'from', label: this.$t('cashbook.from'), type: 'select', required: true, items: ['owner', 'insurance', 'interests', 'other'].map(value => ({ value, label: this.$t('cashbook.from_' + value) })) },
          ...(from === 'owner' ? [{ key: 'estate', label: this.$t('cashbook.estate'), hint: this.$t('estate.shares.receipt'), type: 'select', multiple: true, required: true, items: this.estates.map(({ _id, num }) => ({ value: _id, label: this.$t('sale.estate', { num }) })) }] : []),
          { key: 'amount', label: this.$t('cashbook.amount'), type: 'money', required: true, min: 0.01 },
          { key: 'date', label: this.$t('cashbook.date'), type: 'date', required: true },
          { key: 'label', label: this.$t('cashbook.label'), required: true }
        ],
        values: { from: 'owner', date: new Date().toISOString() },
        save: ({ from, estate, amount, date, label }) => FundingService.recordReceipt(this.condoid, { from, ...(from === 'owner' && { estate }), amount: Number(amount), date, label }),
        saved: () => this.load()
      })
    },
    async generate () {
      this.sending = true
      try {
        await FundingService.generateCashBook(this.condoid, this.exerciseid)
        this.generated = true
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    }
  }
}
</script>
