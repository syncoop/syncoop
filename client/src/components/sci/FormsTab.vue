<template>
  <v-card>
    <div class="d-flex flex-wrap ga-4 pa-4 align-center">
      <v-select v-model="exerciseid" :items="exercises" item-title="label" item-value="_id" :label="$t('accounting.exercise.title')" density="compact" hide-details max-width="180" @update:model-value="refresh"></v-select>
      <v-chip v-if="forms" size="small">{{ $t(forms.closed ? 'sci.accounts.closed' : 'sci.accounts.estimated') }}</v-chip>
    </div>
    <v-card-text v-if="forms">
      <v-alert type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.forms.help') }}<template v-if="isOwner"> {{ $t('sci.unfurnished.forms') }}</template></v-alert>
      <v-alert v-if="forms.pendingResult" type="warning" variant="tonal" class="mb-4">
        {{ $t('sci.forms.pendingResult') }}
        <MoneyValue :value="forms.pendingResult" nomark />
      </v-alert>
      <v-row>
        <v-col v-for="{ key, name, list } in tables" :key="key" cols="12" md="6">
          <h4 class="text-title-large mb-2">{{ name }}</h4>
          <v-table density="compact">
            <tbody>
              <template v-for="box in list" :key="box">
                <tr v-if="key === 'a' && box === '142' && forms.pendingResult">
                  <td></td><td>{{ $t('sci.forms.pendingEquity') }}</td><td class="text-right">{{ Math.round(forms.pendingResult).toLocaleString($i18n.locale) }}</td>
                </tr>
                <tr><td>{{ box }}</td><td>{{ $t('sci.forms.' + key + '_' + box) }}</td><td class="text-right text-no-wrap">{{ forms[key][box].toLocaleString($i18n.locale) }}</td></tr>
              </template>
            </tbody>
          </v-table>
        </v-col>
      </v-row>
      <template v-if="forms.fiscal">
        <h4 class="text-title-large mt-6 mb-2">2031, 2033-B</h4>
        <FurnishedResult :result="forms.fiscal" />
      </template>
      <h4 v-if="!forms.fiscal" class="text-title-large mt-6 mb-2">2065</h4>
      <v-table v-if="!forms.fiscal" density="compact">
        <tbody>
          <tr><th>{{ $t('sci.forms.beforeLosses') }}</th><td class="text-right"><MoneyValue :value="forms.tax.taxable" nomark colored /></td></tr>
          <template v-if="forms.tax.base != null">
            <tr><th>{{ $t('sci.forms.usedLosses') }}</th><td class="text-right"><MoneyValue :value="forms.tax.usedlosses" nomark /></td></tr>
            <tr><th>{{ $t('sci.forms.taxBase') }}</th><td class="text-right"><MoneyValue :value="forms.tax.base" nomark /></td></tr>
            <template v-if="forms.tax.reducedbase != null">
              <tr><th>{{ $t('sci.forms.normalBase') }}</th><td class="text-right"><MoneyValue :value="forms.tax.base - forms.tax.reducedbase" nomark /></td></tr>
              <tr><th>{{ $t('sci.forms.reducedBase') }}</th><td class="text-right"><MoneyValue :value="forms.tax.reducedbase" nomark /></td></tr>
            </template>
          </template>
          <tr v-if="forms.tax.reducedbase == null"><td colspan="2">{{ $t('sci.forms.missingBase') }}</td></tr>
          <tr><th>{{ $t('sci.accounts.tax') }}</th><td class="text-right"><MoneyValue :value="forms.tax.tax" nomark /></td></tr>
        </tbody>
      </v-table>
    </v-card-text>
  </v-card>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'
import FurnishedResult from '@/components/sci/FurnishedResult.vue'
import CondominiumService from '@/services/CondominiumService'
import sci from '@/utils/sci'

/** Boxes of the simplified tax forms of a company with the corporate tax. */
export default {
  name: 'FormsTab',
  mixins: [sci],
  components: {
    FurnishedResult,
    MoneyValue
  },
  data: () => ({
    exercises: [],
    exerciseid: undefined,
    forms: undefined
  }),
  computed: {
    tables () {
      return [
        { key: 'a', name: '2033-A', list: ['028', '030', '044', '048', '068', '072', '084', '096', '110', '112', '120', '132', '134', '136', '142', '156', '166', '169', '172', '173', '175', '176', '180'] },
        { key: 'b', name: '2033-B', list: ['218', '230', '232', '242', '244', '252', '254', '262', '264', '270', '294', '306', '310', '352', '354', '360', '370', '372'].filter(box => this.forms?.b[box] != null) }
      ]
    }
  },
  mounted: async function () {
    try {
      this.exercises = (await CondominiumService.getAccountingExercises(this.condoid)).filter(({ state }) => state !== 'canceled').sort((a, b) => b.fromdate.localeCompare(a.fromdate))
      // The last one which is over
      this.exerciseid = (this.exercises.find(({ todate }) => new Date(todate) < new Date()) || this.exercises[0])?._id
      await this.refresh()
    } catch (error) {
      this.showError(error)
    }
  },
  methods: {
    async refresh () {
      try {
        this.forms = this.exerciseid && await this.get('/statements/' + this.exerciseid + '/forms')
      } catch (error) {
        this.showError(error)
      }
    }
  }
}
</script>
