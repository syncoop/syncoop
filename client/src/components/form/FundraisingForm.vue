<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title class="d-flex align-center">
          {{ $t('fundraising.title') }}
          <v-spacer></v-spacer>
          <v-chip class="ma-2" size="small">{{ $t('fundraising.state_' + fundraising.state) }}</v-chip>
          <v-btn class="ma-2" v-if="fundraisingid && fundraising.state === 'draft'" @click="changeState('published')" :disabled="sending" color="primary" size="small">{{ $t('form.publish') }}</v-btn>
          <v-btn class="ma-2" v-if="fundraisingid && fundraising.state === 'draft'" @click="changeState('canceled')" :disabled="sending" color="error" size="small">{{ $t('form.cancel') }}</v-btn>
        </v-card-title>

        <v-card-text>
          <v-btn v-if="fundraisingid && condoStore.canAudit" class="mb-4" variant="tonal" :to="{ path: '/condominium/' + condoid + '/worksfund', query: { call: fundraisingid } }">{{ $t('reserve.track') }}</v-btn>
          <v-text-field v-model="fundraising.label" :disabled="checkDisabled" :label="$t('fundraising.label')"
            :rules="$rules('required', $t('fundraising.label'))" required></v-text-field>
          <BudgetSelection :condoid="condoid" :budgets="fundraising.budgets" :disabled="checkDisabled" @onSelectionChanged="budgetSelectionChanged" />
          <v-alert v-if="deliveryFailed" type="warning">{{ $t('fundraising.deliveryFailed') }}</v-alert>
          <v-alert v-if="fundraising.state === 'draft'" type="info" variant="tonal">{{ $t('fundraising.autoSend') }}</v-alert>
          <v-expansion-panels multiple v-model="panel">
            <v-expansion-panel key="0">
              <v-expansion-panel-title>{{ $t('fundraising.splits') }}</v-expansion-panel-title>
              <v-expansion-panel-text>
                <v-row v-for="(split, index) in fundraising.splits" :key="index">
                  <v-col v-if="fundraising.state === 'published' && split.entries.length" cols="12">
                    <v-chip v-if="split.entries.every(sent)" color="success" prepend-icon="mdi-check">{{ $t('fundraising.sent') }}</v-chip>
                    <v-btn v-else-if="condoStore.hasWritePermission" color="primary" :disabled="sending" prepend-icon="mdi-send" @click="sendSplit(index)">
                      {{ $t('fundraising.sendOwners') }}
                    </v-btn>
                  </v-col>
                  <v-col cols="12" md="6">
                    <DateField v-model="split.requestdate" :disabled="checkDisabled" :label="$t('fundraising.requestdate')" :rules="$rules('required', $t('fundraising.requestdate'))"></DateField>
                    <DateField v-model="split.duedate" :disabled="checkDisabled" :label="$t('fundraising.duedate')" :rules="$rules('required', $t('fundraising.duedate'))"></DateField>
                    <v-text-field v-for="(amount, aindex) in split.amounts" :key="aindex" type="number" min="0" v-model="split.amounts[aindex]" :disabled="checkDisabled" :label="$t('fundraising.amount')"
                    :rules="$rules('required', $t('fundraising.amount'))" required :prefix="locale.unit_money_acronym"></v-text-field>
                  </v-col>
                  <v-col cols="10" md="5">
                    <v-virtual-scroll :items="split.entries" height="200" item-height="64">
                    <template v-slot:default="{ item }">
                      <FundraisingSplitEntry :condoid="fundraising.condo" :fundraisingid="fundraising._id" :splitindex="index" :key="item.accountingentries[0]" :item="item" />

                      <v-divider></v-divider>
                    </template>
                    </v-virtual-scroll>
                  </v-col>
                  <v-col cols="2" md="1">
                    <v-btn color="error" :disabled="checkDisabled" icon size="small" @click="removeSplit(index)">
                      <v-icon>mdi-minus</v-icon>
                    </v-btn>
                  </v-col>
                </v-row>
                <v-row>
                  <v-col>
                    <v-btn color="primary" :disabled="checkDisabled" icon size="small" @click="addSplit">
                      <v-icon>mdi-plus</v-icon>
                    </v-btn>
                  </v-col>
                </v-row>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="checkDisabled" color="primary" v-if="!fundraisingid" variant="text">{{ $t('form.create') }}</v-btn>
          <v-btn type="submit" :disabled="checkDisabled" color="primary" v-if="fundraisingid" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
      <v-snackbar v-model="showKept">{{ $t('fundraising.kept') }}</v-snackbar>
    </v-form>
    <EstateSharesDialog ref="shares" :condoid="condoid" @saved="changeState('published')" />
    <GenericDeleteButton @delete="onDelete" v-if="fundraisingid" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import BudgetSelection from './BudgetSelection.vue'
import FundraisingSplitEntry from './FundraisingSplitEntry.vue'
import EstateSharesDialog from './EstateSharesDialog.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Fundraising',
  components: {
    BudgetSelection,
    EstateSharesDialog,
    FundraisingSplitEntry,
    GenericDeleteButton
  },
  props: ['condoid', 'fundraisingid'],
  data: () => ({
    showSuccess: false,
    showKept: false,
    deliveryFailed: false,
    sending: false,
    locale: {},
    fundraising: {
      state: 'draft',
      splits: []
    },
    panel: [0]
  }),
  mounted: function () {
    this.locale = this.condoStore.locale

    if (this.fundraisingid) {
      this.loadFundraising()
    }
  },
  computed: {
    ...mapStores(useCondoStore),
    checkDisabled () {
      return (this.sending || (this.fundraisingid && this.fundraising.state !== 'draft'))
    }
  },
  methods: {
    loadFundraising () {
      return CondominiumService.getFundraising(this.condoid, this.fundraisingid).then(
        (fundraising) => {
          this.fundraising = fundraising
        },
        UIService.showRestError
      )
    },
    budgetSelectionChanged (budgets) {
      // Each call has one amount by budget: keep the ones of the budgets still selected
      const previous = this.fundraising.budgets || []
      this.fundraising.splits.forEach(split => {
        split.amounts = budgets.map(budget => split.amounts[previous.indexOf(budget)] ?? 0)
      })
      this.fundraising.budgets = budgets
    },
    addSplit () {
      this.fundraising.splits.push({ requestdate: undefined, duedate: undefined, entries: [], amounts: (this.fundraising.budgets || []).map(() => 0) })
    },
    removeSplit (index) {
      this.fundraising.splits.splice(index, 1)
    },
    sent (entry) {
      return !!(entry.document || entry.sentAt)
    },
    async sendSplit (index) {
      if (this.sending || !window.confirm(this.$t('fundraising.confirmSend', { number: index + 1, date: this.$date(this.fundraising.splits[index].requestdate) }))) return
      this.sending = true
      try {
        const result = await CondominiumService.sendFundraising(this.condoid, this.fundraisingid, index)
        this.deliveryFailed = result.failures > 0
        await this.loadFundraising()
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    },
    changeState (state) {
      this.sending = true
      CondominiumService.updateFundraisingState(this.condoid, this.fundraising._id, state).then(
        async result => {
          this.deliveryFailed = result.delivery?.failures > 0
          // With the entries created when it is published
          await this.loadFundraising()
          this.sending = false
        },
        error => {
          this.sending = false
          if (UIService.isMissingShares(error)) {
            // It is published once the shares are saved
            this.$refs.shares.open(error.data)
          } else {
            UIService.showRestError(error, this.$t('error.form.update'))
          }
        }
      )
    },
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      if (this.fundraisingid) {
        CondominiumService.updateFundraising(this.condoid, this.fundraisingid, this.fundraising).then(
          () => {
            this.showSuccess = true
            this.sending = false
          },
          error => {
            UIService.showRestError(error, this.$t('error.form.update'))
            this.sending = false
          }
        )
      } else {
        CondominiumService.createFundraising(this.condoid, this.fundraising).then(
          (fundraising) => {
            this.$router.push('/condominium/' + this.condoid + '/fundraising/' + fundraising._id)
          },
          error => {
            UIService.showRestError(error)
            this.sending = false
          }
        )
      }
    },
    onDelete () {
      this.showSuccess = false
      this.showKept = false
      this.sending = true

      CondominiumService.deleteFundraising(this.condoid, this.fundraising._id).then(
        async ({ kept }) => {
          if (kept > 0) {
            // The confirmed calls never change
            await this.loadFundraising()
            this.showKept = true
            this.sending = false
          } else {
            this.$router.push('/condominium/' + this.condoid + '/fundraisings')
          }
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    }
  }
}
</script>
