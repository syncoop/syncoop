<template>
  <v-dialog v-model="shown" max-width="900" :persistent="sending">
    <v-card>
      <v-card-title class="text-wrap">{{ $t('books.votedbudget', { year }) }}</v-card-title>
      <v-form @submit.prevent="$validated($event, save)">
        <v-card-text>
          <p class="mb-4">{{ $t('books.votedbudget_help') }}</p>
          <v-row v-for="(line, index) in lines" :key="index" density="compact">
            <v-col cols="12" sm="5"><v-select v-model="line.number" :label="$t('books.account')" :items="accounts" :rules="$rules('required', $t('books.account'))"></v-select></v-col>
            <v-col cols="12" sm="3"><v-select v-model="line.key" :label="$t('books.key')" :items="keys"></v-select></v-col>
            <v-col cols="9" sm="3"><v-text-field v-model="line.amount" type="number" min="0" step="0.01" :label="$t('books.amount')" :rules="$rules('required', $t('books.amount'))"></v-text-field></v-col>
            <v-col cols="3" sm="1"><v-btn icon="mdi-minus" size="small" color="error" variant="text" :aria-label="$t('form.delete.button')" @click="lines.splice(index, 1)"></v-btn></v-col>
          </v-row>
          <v-btn prepend-icon="mdi-plus" variant="text" color="primary" @click="lines.push({ key: '' })">{{ $t('books.addline') }}</v-btn>
          <p class="text-right"><strong>{{ $t('books.total') }} <MoneyValue :value="total" nomark /></strong></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" :disabled="sending" @click="shown = false">{{ $t('form.cancel') }}</v-btn>
          <v-btn color="primary" variant="text" type="submit" :disabled="sending">{{ $t('form.save') }}</v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'VotedBudget',
  components: {
    MoneyValue
  },
  props: ['condoid', 'statements'],
  emits: ['saved'],
  data: () => ({
    shown: false,
    sending: false,
    year: undefined,
    lines: []
  }),
  computed: {
    accounts () {
      return this.statements.numbers.map(({ _id, code, label }) => ({ value: _id, title: code + ' ' + label }))
    },
    keys () {
      return [{ value: '', title: this.$t('books.group_general') }, ...this.statements.keys.map(({ _id, label }) => ({ value: _id, title: label }))]
    },
    total () {
      return this.lines.reduce((total, { amount }) => total + (Number(amount) || 0), 0)
    }
  },
  methods: {
    open (year) {
      this.year = year
      this.lines = this.statements.voted[year].map(({ number, key, amount }) => ({ number, key: key || '', amount }))
      if (this.lines.length === 0) {
        this.lines.push({ key: '' })
      }
      this.shown = true
    },
    async save () {
      this.sending = true
      try {
        await CondominiumService.saveVotedBudget(this.condoid, this.year, this.lines.map(({ number, key, amount }) => ({ number, amount: Number(amount), ...(key && { key }) })))
        this.shown = false
        this.$emit('saved')
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    }
  }
}
</script>
