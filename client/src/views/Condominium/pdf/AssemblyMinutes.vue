<template>
  <!-- The identifier tells the server that the page is complete -->
  <div id="minutes" class="w-100" v-if="assembly && hoa">
    <AssemblyHeader :assembly="assembly" :hoa="hoa" :title="$t('meeting.assembly.minutes')">
      <div>
        <template v-for="key in signatories" :key="key"><span>{{ $t('meeting.assembly.' + key) }}</span><strong>{{ assembly.bureau?.[key] || (assembly.electronic ? '-' : blank) }}</strong></template>
      </div>
    </AssemblyHeader>
    <p v-if="assembly.opendate">{{ $t('meeting.assembly.minutes_votes', { from: $moment(assembly.opendate), to: $moment(assembly.closedate) }) }}</p>

    <h2 class="pdf-section">{{ $t('meeting.assembly.attendance') }}</h2>
    <table class="pdf-table">
      <thead>
        <tr>
          <th>{{ $t('estate.owner') }}</th>
          <th>{{ $t('meeting.assembly.attendance') }}</th>
          <th class="number">{{ $t('meeting.assembly.votes') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="participant in participants" :key="participant.owner">
          <td>{{ getName(participant.refs.owner) }} <span v-if="participant.remote">({{ $t("live.remote") }})</span></td>
          <td>{{ getAttendance(participant) }}</td>
          <td class="number">{{ participant.weight }}</td>
        </tr>
      </tbody>
    </table>

    <p v-for="(entry, index) in assembly.history?.filter(e => e.action === 'incident')" :key="'incident-' + index">
      {{ $t('live.incident') }} · {{ $moment(entry.date) }} · {{ assembly.agenda.find(i => i._id === entry.item)?.label }} — {{ entry.note }}
    </p>
    <template v-if="assembly.movements?.length">
      <h3 class="text-title-medium mt-6 mb-2">{{ $t('meeting.assembly.movements') }}</h3>
      <p v-for="(movement, index) in assembly.movements" :key="index">{{ $moment(movement.date) }}: {{ $t('meeting.assembly.movement_' + movement.type, { name: getOwner(movement.owner) }) }}<template v-if="movement.agendaitem"> ({{ $t('meeting.assembly.movement_before', { label: assembly.agenda.find(({ _id }) => _id === movement.agendaitem)?.label }) }})</template></p>
    </template>
    <AssemblyResults v-if="assembly.results" class="minutes-item mt-6" :assembly="assembly" attendance-only />

    <h2 class="pdf-section">{{ $t('meeting.assembly.agenda') }}</h2>
    <div v-for="{ item, section, result } in items" :key="item._id" class="minutes-item mb-6">
      <h3 class="minutes-label">{{ section }}. {{ item.label }}<template v-if="item.secondof"> - {{ $t('meeting.assembly.secondvote') }}</template><template v-if="item.amended"> ({{ $t('meeting.assembly.amended').toLowerCase() }})</template></h3>
      <p class="minutes-text">{{ item.description }}</p>
      <p v-if="item.state === 'notapplicable'"><em>{{ $t('meeting.assembly.withdrawn') }}</em></p>
      <template v-else-if="result">
        <p>{{ $t('meeting.assembly.majority_' + item.majority) }}</p>
        <table class="pdf-table my-2">
          <tbody>
            <tr v-for="choice in choices" :key="choice.key">
              <td class="minutes-choice">{{ $t(choice.label) }}</td>
              <td class="minutes-count number">{{ $t('meeting.assembly.votecount', { count: result[choice.key].weight, total: assembly.totalweight }) }}</td>
              <td>{{ choice.named ? getVoters(item, choice.vote) : '' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="getIgnored(item)">{{ $t('meeting.assembly.amended_ignored') }}: {{ getIgnored(item) }}</p>
        <p><strong class="minutes-result" :class="{ rejected: !result.adopted }">{{ $t(result.adopted ? 'meeting.assembly.adopted' : 'meeting.assembly.rejected') }}</strong><template v-if="item.ended">, {{ $t('meeting.assembly.ended').toLowerCase() }}</template></p>
      </template>
      <p v-else><em>{{ $t('meeting.assembly.novote_item') }}</em></p>
      <p v-if="item.mention" class="minutes-text">{{ $t('meeting.assembly.mention') }}: {{ item.mention }}</p>
    </div>

    <p v-if="assembly.electronic" class="mt-8"><strong>{{ $t('meeting.assembly.signed_page') }}</strong></p>
    <div v-else class="pdf-signatures">
      <div v-for="key in signatories" :key="key">
        <span class="pdf-label">{{ $t('meeting.assembly.' + key) }}</span>
        <strong>{{ assembly.bureau?.[key] }}</strong>
        <div>{{ $t('meeting.assembly.signature') }}</div>
      </div>
    </div>
  </div>
</template>

<script>
import AssemblyHeader from '@/components/pdf/AssemblyHeader.vue'
import AssemblyResults from '@/components/AssemblyResults.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName, getSections, isIgnored } from '@/utils/assembly'

export default {
  name: 'AssemblyMinutes',
  components: {
    AssemblyHeader,
    AssemblyResults
  },
  data: () => ({
    hoa: undefined,
    assembly: undefined,
    blank: '........................................',
    signatories: ['president', 'secretary', 'scrutineers']
  }),
  computed: {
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
h3 {
  break-after: avoid;
}

.minutes-label {
  font-size: 1.05rem;
  font-weight: 600;
}

.minutes-choice {
  width: 18%;
}

.minutes-count {
  width: 24%;
}

.minutes-result {
  color: #2e7d32;
}

.minutes-result.rejected {
  color: #c62828;
}

.minutes-item {
  break-inside: avoid;
}

.minutes-text {
  white-space: pre-line;
}
</style>
