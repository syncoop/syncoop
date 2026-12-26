<template>
  <!-- The identifier tells the server that the page is complete -->
  <div id="minutes" class="w-100" v-if="assembly && hoa">
    <v-row>
      <v-col>
        {{ hoa.name }}<br />
        {{ hoa.address?.street }}<br />
        {{ hoa.address?.postalcode }} {{ hoa.address?.city }}
      </v-col>
      <v-col class="text-right"><strong>{{ condo.name }}</strong></v-col>
    </v-row>

    <h1 class="text-headline-medium text-center my-6">{{ $t('meeting.assembly.minutes') }}<br />{{ assembly.label }}</h1>
    <p>{{ $t('meeting.assembly.' + assembly.type) }}, {{ $datetime(assembly.date) }}<template v-if="assembly.place">, {{ assembly.place }}</template></p>
    <p v-if="assembly.opendate">{{ $t('meeting.assembly.minutes_votes', { from: $datetime(assembly.opendate), to: $datetime(assembly.closedate) }) }}</p>
    <p v-for="key in signatories" :key="key">{{ $t('meeting.assembly.' + key) }}: {{ assembly.bureau?.[key] || blank }}</p>

    <h2 class="text-title-large mt-8 mb-2">{{ $t('meeting.assembly.attendance') }}</h2>
    <v-table density="compact">
      <thead>
        <tr>
          <th>{{ $t('estate.owner') }}</th>
          <th>{{ $t('meeting.assembly.attendance') }}</th>
          <th class="text-right">{{ $t('meeting.assembly.votes') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="participant in participants" :key="participant.owner">
          <td>{{ getName(participant.refs.owner) }}</td>
          <td>{{ getAttendance(participant) }}</td>
          <td class="text-right">{{ participant.weight }}</td>
        </tr>
      </tbody>
    </v-table>

    <template v-if="assembly.movements?.length">
      <h3 class="text-title-medium mt-6 mb-2">{{ $t('meeting.assembly.movements') }}</h3>
      <p v-for="(movement, index) in assembly.movements" :key="index">{{ $datetime(movement.date) }}: {{ $t('meeting.assembly.movement_' + movement.type, { name: getOwner(movement.owner) }) }}<template v-if="movement.agendaitem"> ({{ $t('meeting.assembly.movement_before', { label: assembly.agenda.find(({ _id }) => _id === movement.agendaitem)?.label }) }})</template></p>
    </template>
    <AssemblyResults v-if="assembly.results" class="minutes-item mt-6" :assembly="assembly" attendance-only />

    <h2 class="text-title-large mt-8 mb-2">{{ $t('meeting.assembly.agenda') }}</h2>
    <div v-for="{ item, section, result } in items" :key="item._id" class="minutes-item mb-6">
      <h3 class="text-title-medium">{{ section }} {{ item.label }}<template v-if="item.secondof"> - {{ $t('meeting.assembly.secondvote') }}</template><template v-if="item.amended"> ({{ $t('meeting.assembly.amended').toLowerCase() }})</template></h3>
      <p class="minutes-text">{{ item.description }}</p>
      <p v-if="item.state === 'notapplicable'"><em>{{ $t('meeting.assembly.withdrawn') }}</em></p>
      <template v-else-if="result">
        <p>{{ $t('meeting.assembly.majority_' + item.majority) }}</p>
        <p v-for="choice in choices" :key="choice.key">
          {{ $t(choice.label) }}: {{ $t('meeting.assembly.votecount', { count: result[choice.key].weight, total: assembly.totalweight }) }}
          <template v-if="choice.named && getVoters(item, choice.vote)">({{ getVoters(item, choice.vote) }})</template>
        </p>
        <p v-if="getIgnored(item)">{{ $t('meeting.assembly.amended_ignored') }}: {{ getIgnored(item) }}</p>
        <p><strong>{{ $t(result.adopted ? 'meeting.assembly.adopted' : 'meeting.assembly.rejected') }}</strong><template v-if="item.ended">, {{ $t('meeting.assembly.ended').toLowerCase() }}</template></p>
      </template>
      <p v-else><em>{{ $t('meeting.assembly.novote_item') }}</em></p>
      <p v-if="item.mention" class="minutes-text">{{ $t('meeting.assembly.mention') }}: {{ item.mention }}</p>
    </div>

    <v-row class="minutes-item mt-8">
      <v-col v-for="key in signatories" :key="key">
        <strong>{{ $t('meeting.assembly.' + key) }}</strong><br />
        {{ assembly.bureau?.[key] }}
        <div class="minutes-signature">{{ $t('meeting.assembly.signature') }}</div>
      </v-col>
    </v-row>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import AssemblyResults from '@/components/AssemblyResults.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName, getSections, isIgnored } from '@/utils/assembly'

export default {
  name: 'AssemblyMinutes',
  components: {
    AssemblyResults
  },
  data: () => ({
    condo: {},
    hoa: undefined,
    assembly: undefined,
    blank: '........................................',
    signatories: ['president', 'secretary', 'scrutineers']
  }),
  computed: {
    ...mapStores(useCondoStore),
    /** The French law requires the names of the co-owners who refused or abstained. */
    choices () {
      const named = this.assembly.region === 'fr'
      return [
        { key: 'for', label: 'meeting.assembly.votefor', vote: 'voted', named: false },
        { key: 'against', label: 'meeting.assembly.voteagainst', vote: 'refused', named },
        { key: 'abstention', label: 'meeting.assembly.voteabsent', vote: 'skipped', named }
      ]
    },
    participants () {
      return [...this.assembly.participants].sort((a, b) => getName(a.refs.owner).localeCompare(getName(b.refs.owner)))
    },
    items () {
      const sections = getSections(this.assembly.agenda)
      return this.assembly.agenda.map((item, index) => ({
        item, section: sections[index], result: this.assembly.results?.items.find(({ agendaitem }) => agendaitem === item._id)
      }))
    }
  },
  mounted: function () {
    const { condoid, assemblyid } = this.$route.params
    this.condo = this.condoStore.getCondo
    CondominiumService.getCondoHOA(condoid).then((hoa) => {
      this.hoa = hoa
    }, UIService.showRestError)
    CondominiumService.getAssembly(condoid, assemblyid, true).then((assembly) => {
      this.assembly = assembly
    }, UIService.showRestError)
  },
  methods: {
    getOwner (owner) {
      return getName(this.assembly.participants.find(participant => participant.owner === owner)?.refs.owner)
    },
    getName,
    getAttendance ({ procuration, correspondence, attend, refs }) {
      if (procuration) {
        return this.$t('meeting.assembly.representedby', { name: getName(refs.procuration) })
      }
      if (correspondence) {
        return this.$t('meeting.assembly.correspondence_received', { date: this.$date(correspondence + 'T00:00') })
      }
      return this.$t(attend ? 'meeting.assembly.present' : 'meeting.assembly.absent')
    },
    getVoters (item, vote) {
      return this.getNames(this.participants.filter(({ votes }) => votes?.[item._id] === vote))
    },
    /** The law considers them as absent for this item, and requires their names. */
    getIgnored (item) {
      return this.getNames(this.participants.filter(participant => isIgnored(participant, item)))
    },
    getNames (participants) {
      return participants
        .map(({ refs, weight }) => getName(refs.owner) + ': ' + weight)
        .join(', ')
    }
  }
}
</script>
<style scoped>
h2,
h3 {
  break-after: avoid;
}

.minutes-item {
  break-inside: avoid;
}

.minutes-text {
  white-space: pre-line;
}

.minutes-signature {
  height: 100px;
}
</style>
