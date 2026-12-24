<template>
  <div>
    <v-alert v-if="assembly.state === 'opened'" type="info" variant="tonal" density="compact" class="my-4">{{ $t('meeting.assembly.results_provisional') }}</v-alert>

    <h4 v-if="!attendanceOnly" class="text-title-large mt-4 mb-2">{{ $t('meeting.assembly.attendance') }}</h4>
    <v-table density="compact">
      <thead>
        <tr>
          <th></th>
          <th class="text-right">{{ $t('meeting.assembly.owners') }}</th>
          <th class="text-right">{{ $t('meeting.assembly.votes') }}</th>
          <th class="text-right">%</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="key in attendances" :key="key">
          <td>{{ $t('meeting.assembly.' + key) }}</td>
          <td class="text-right">{{ results.attendance[key].count }}</td>
          <td class="text-right">{{ results.attendance[key].weight }}</td>
          <td class="text-right">{{ getPercent(results.attendance[key]) }}</td>
        </tr>
        <tr v-if="unowned.weight > 0">
          <td>{{ $t('meeting.assembly.unowned') }}</td>
          <td></td>
          <td class="text-right">{{ unowned.weight }}</td>
          <td class="text-right">{{ getPercent(unowned) }}</td>
        </tr>
        <tr>
          <td><strong>{{ $t('meeting.assembly.total') }}</strong></td>
          <td class="text-right"><strong>{{ results.total.count }}</strong></td>
          <td class="text-right"><strong>{{ results.total.weight }}</strong></td>
          <td></td>
        </tr>
      </tbody>
    </v-table>

    <p v-if="reduced" class="mt-2">{{ $t('meeting.assembly.reduced', { name: getName(reduced.refs?.owner), count: reduced.weight, fraction: reduced.fraction }) }}</p>

    <template v-if="!attendanceOnly">
    <h4 class="text-title-large mt-6 mb-2">{{ $t('meeting.assembly.votes') }}</h4>
    <v-table v-if="rows.length > 0" density="compact">
      <thead>
        <tr>
          <th>{{ $t('meeting.assembly.agenda_item') }}</th>
          <th>{{ $t('meeting.assembly.majority') }}</th>
          <th class="text-right">{{ $t('meeting.assembly.votefor') }}</th>
          <th class="text-right">{{ $t('meeting.assembly.voteagainst') }}</th>
          <th class="text-right">{{ $t('meeting.assembly.voteabsent') }}</th>
          <th>{{ $t('meeting.assembly.result') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ item, section, result } in rows" :key="item._id">
          <td>{{ section }} {{ item.label }}<template v-if="item.secondof"> - {{ $t('meeting.assembly.secondvote') }}</template></td>
          <td>{{ $t('meeting.assembly.majority_' + item.majority) }}</td>
          <td v-for="choice in ['for', 'against', 'abstention']" :key="choice" class="text-right">
            {{ result[choice].weight }}
            <div class="text-medium-emphasis text-no-wrap">{{ getPercent(result[choice]) }}</div>
            <div class="text-medium-emphasis text-no-wrap">{{ $t('meeting.assembly.ownercount', { count: result[choice].count }) }}</div>
          </td>
          <td><v-chip :color="result.adopted ? 'success' : 'error'" size="small">{{ $t(result.adopted ? 'meeting.assembly.adopted' : 'meeting.assembly.rejected') }}</v-chip></td>
        </tr>
      </tbody>
    </v-table>
    <p v-else>{{ $t('meeting.assembly.novote') }}</p>
    </template>
  </div>
</template>
<script>
import { getName, getSections } from '@/utils/assembly'

export default {
  name: 'AssemblyResults',
  props: {
    assembly: { type: Object, required: true },
    attendanceOnly: Boolean
  },
  computed: {
    results () {
      return this.assembly.results
    },
    attendances () {
      return ['present', 'represented', ...(this.assembly.correspondencedeadline ? ['correspondence'] : []), 'absent']
    },
    /** Nobody can vote for these estates, but the absolute and double majorities depend on all the votes. */
    unowned () {
      const { total, attendance } = this.results
      const owned = Object.values(attendance).reduce((sum, { weight }) => sum + weight, 0)
      return { weight: Math.round((total.weight - owned) * 1000) / 1000 }
    },
    reduced () {
      return this.assembly.participants.find(({ weight, fraction }) => weight < fraction)
    },
    rows () {
      const sections = getSections(this.assembly.agenda)
      return this.assembly.agenda
        .map((item, index) => ({ item, section: sections[index], result: this.results.items.find(result => result.agendaitem === item._id) }))
        .filter(({ result }) => result)
    }
  },
  methods: {
    getName,
    getPercent ({ weight }) {
      const total = this.results.total.weight
      return (total > 0 ? Math.round(weight / total * 1000) / 10 : 0).toLocaleString(this.$i18n.locale) + ' %'
    }
  }
}
</script>
