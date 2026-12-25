<template>
  <v-row justify="space-around">
    <v-col cols="12" sm="5" v-for="exercise in exercises" :key="exercise._id">
      <v-card height="100%" :color="getExerciseColor(exercise.state)">
        <div class="d-flex flex-nowrap justify-space-between">
          <div>
            <v-card-title>{{ exercise.label }}</v-card-title>
            <v-card-subtitle>
              {{ $t('accounting.fromdate') }} {{ $date(exercise.fromdate) }}
              {{ $t('accounting.todate') }} {{ $date(exercise.todate) }}
              <div v-if="exercise.approval">{{ $t('approval.' + exercise.approval.state, { date: $date(exercise.approval.date) }) }}</div>
            </v-card-subtitle>
          </div>
        </div>
        <v-card-actions class="flex-wrap">
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exercise._id)" variant="text">{{ $t('form.browse') }}</v-btn>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exercise._id + '/edit')" variant="text" v-if="!readOnly && !condoStore.isSCI && exercise.state !== 'closed'">{{ $t('form.edit') }}</v-btn>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + exercise._id + '/statements')" variant="text" v-if="!condoStore.isSCI && exercise.state !== 'canceled'">{{ $t('books.statements') }}</v-btn>
          <v-btn @click="approve(exercise)" variant="text" v-if="!readOnly && !condoStore.isSCI && exercise.state === 'closed'">{{ $t('approval.title') }}</v-btn>
          <AccountingExerciseStateButtons :condoid="condoid" :exercise="exercise" @changed="load" v-if="!readOnly && !condoStore.isSCI" />
        </v-card-actions>
      </v-card>
    </v-col>
    <v-col cols="12" sm="5" v-if="!readOnly && !condoStore.isSCI">
      <v-card height="100%">
        <div class="d-flex flex-nowrap justify-space-between">
          <div>
            <v-card-title>{{ $t('accounting.exercise.new.title') }}</v-card-title>
          </div>
        </div>
        <v-card-text>
          {{ $t('accounting.exercise.new.description') }}
        </v-card-text>
        <v-card-actions>
          <v-btn @click="$router.push('/condominium/' + condoid + '/accounting/exercise/create')" variant="text">{{ $t('form.create') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-col>
    <FormDialog ref="dialog" />
  </v-row>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AccountingExerciseStateButtons from '@/components/AccountingExerciseStateButtons.vue'
import FormDialog from '@/components/FormDialog.vue'
import BankService from '@/services/BankService'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  components: {
    AccountingExerciseStateButtons,
    FormDialog
  },
  props: ['condoid', 'readOnly'],
  data: () => ({
    exercises: []
  }),
  // The years of an SCI follow each other, and are closed from its results
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.load()
  },
  methods: {
    load () {
      CondominiumService.getAccountingExercises(this.condoid).then(
        (exercises) => {
          this.exercises = exercises
        },
        UIService.showRestError
      )
    },
    /** Vote of the general assembly on the accounts of a closed year. Without a state, it is removed. */
    async approve ({ _id, label, approval }) {
      const assemblies = await CondominiumService.getAssemblies(this.condoid).catch(() => [])
      this.$refs.dialog.open({
        title: this.$t('approval.title') + ' - ' + label,
        text: this.$t('approval.help'),
        fields: ({ state }) => [
          { key: 'state', label: this.$t('approval.state'), type: 'select', items: ['approved', 'refused'].map(value => ({ value, label: this.$t('approval.state_' + value) })) },
          ...(state ? [
            { key: 'date', label: this.$t('approval.date'), type: 'date', required: true },
            { key: 'assembly', label: this.$t('approval.assembly'), type: 'select', items: assemblies.map(({ _id: value, label, date }) => ({ value, label: label + ' - ' + this.$date(date) })) },
            { key: 'note', label: this.$t('approval.note'), type: 'textarea' }
          ] : [])
        ],
        values: approval || { state: 'approved' },
        save: ({ state, date, assembly, note }) => BankService.call(this.condoid, 'put', '/accounting/exercise/' + _id + '/approval', state ? { state, date, assembly: assembly || undefined, note: note || undefined } : {}),
        saved: () => this.load()
      })
    },
    getExerciseColor (state) {
      const colors = {
        opened: 'green-lighten-3',
        closed: 'grey-lighten-3',
        canceled: 'red-lighten-3'
      }
      return colors[state]
    }
  }
}
</script>
