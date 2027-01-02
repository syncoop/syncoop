<template>
  <v-card v-if="entities.length > 0" class="mb-6">
    <v-card-title>{{ $t('hoa.overview.title') }}</v-card-title>
    <v-table>
      <thead>
        <tr>
          <th></th>
          <th class="text-right">{{ $t('hoa.overview.balance') }}</th>
          <th class="text-right">{{ $t('worksplan.fund.title') }}</th>
          <th class="text-right">{{ $t('hoa.overview.late') }}</th>
          <th>{{ $t('hoa.overview.exercise') }}</th>
          <th>{{ $t('hoa.overview.todo') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="entity in entities" :key="entity._id">
          <td>
            <router-link :to="'/condominium/' + entity._id + '/dashboard'">{{ entity.name }}</router-link>
            <div class="text-medium-emphasis">{{ getEntityLabel($t, entity, organisation?.profile === 'professional') }}</div>
          </td>
          <td class="text-right text-no-wrap" :class="{ 'text-red': getBalance(entity) < 0 }">{{ formatAmount(getBalance(entity)) }} €</td>
          <td class="text-right text-no-wrap">
            <router-link v-if="entity.worksfund != null" :to="'/condominium/' + entity._id + '/worksfund'">{{ formatAmount(entity.worksfund) }} €</router-link>
          </td>
          <td class="text-right text-no-wrap"><span v-if="entity.late > 0" class="text-red">{{ formatAmount(entity.late) }} €</span></td>
          <td>{{ entity.exercise?.label }}<div v-if="entity.exercise" class="text-medium-emphasis">{{ formatDay(entity.exercise.todate) }}</div></td>
          <td>
            <div v-for="(task, index) in entity.tasks" :key="index">
              <router-link :to="'/condominium/' + entity._id + '/' + getSuggestionLink(task)">{{ $t('task.' + task.type, { count: task.count, label: task.label }) }}</router-link>
              <span v-if="task.date" class="text-medium-emphasis"> ({{ formatDay(task.date) }})</span>
            </div>
          </td>
        </tr>
      </tbody>
    </v-table>
    <v-card-text v-if="entities.some(item => item.worksfund != null)">
      {{ $t('reserve.total') }} · <strong>{{ formatAmount(entities.reduce((sum, item) => sum + (item.worksfund || 0), 0)) }} €</strong>
    </v-card-text>
  </v-card>
</template>

<script>
import { useUIStore } from '@/store/ui'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'
import { formatAmount } from '@/plugins/format'
import { formatDay, getEntityLabel } from '@/utils/sci'
import { getSuggestionLink } from '@/utils/suggestions'

/** Everything the association manages, on a single page. */
export default {
  name: 'Overview',
  inject: { organisation: { default: null } },
  props: {
    hoaid: { type: String, required: true }
  },
  data: () => ({
    entities: []
  }),
  mounted: function () {
    HOAService.getOverview(this.hoaid).then((entities) => {
      this.entities = entities
      useUIStore().showWork({ suggestions: entities.flatMap(({ tasks }) => tasks), waiting: entities.some(({ waiting }) => waiting) })
    }, error => UIService.showRestError(error, this.$t('error.dataloading')))
  },
  methods: {
    formatAmount,
    formatDay,
    getEntityLabel,
    getSuggestionLink,
    /** The money on the bank account is a debit. */
    getBalance ({ balance }) {
      return -balance
    }
  }
}
</script>
