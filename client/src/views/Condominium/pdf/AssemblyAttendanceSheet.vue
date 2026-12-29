<template>
  <!-- The identifier tells the server that the page is complete -->
  <div id="attendancesheet" class="w-100" v-if="assembly && hoa && sheet">
    <AssemblyHeader :assembly="assembly" :hoa="hoa" :title="$t('meeting.assembly.attendancesheet')">
      <div>
        <span>{{ $t('meeting.assembly.total') }}</span>
        <!-- With the estates without owner -->
        <strong>{{ $t('meeting.assembly.votes') }}: {{ assembly.totalweight }}</strong>
        <div>{{ $t('meeting.assembly.owners') }}: {{ participants.length }}</div>
      </div>
    </AssemblyHeader>

    <table class="pdf-table sheet" :class="{ paper: !sheet.electronic }">
      <thead>
        <tr>
          <th class="person">{{ $t('estate.owner') }}</th>
          <th class="votes number">{{ $t('meeting.assembly.votes') }}</th>
          <th>{{ $t('meeting.assembly.sheet_attendance') }}</th>
          <th class="signature">{{ $t('meeting.assembly.signature').replace(/\s*:$/, '') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="participant in participants" :key="participant.owner">
          <td><strong>{{ getName(participant.refs.owner) }}</strong><br />{{ getAddress(participant.refs.owner) }}</td>
          <td class="number">{{ participant.weight }}</td>
          <td>
            <template v-if="participant.procuration"><strong>{{ getName(participant.refs.procuration) }}</strong><br />{{ getAddress(participant.refs.procuration) }}</template>
            <template v-else-if="participant.correspondence">{{ $t('meeting.assembly.correspondence_received', { date: $date(participant.correspondence + 'T00:00') }) }}</template>
            <template v-else-if="assembly.state === 'closed'">{{ $t(participant.attend ? 'meeting.assembly.present' : 'meeting.assembly.absent') }}</template>
            <div v-if="participant.remote">{{ $t('live.remote') }}</div>
          </td>
          <td>
            <template v-if="getSignature(participant)">
              <img class="drawn" :src="getSignature(participant).image" alt="">
              <small>{{ $t('meeting.assembly.sheet_electronic', { date: $moment(getSignature(participant).date) }) }}</small>
            </template>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="assembly.state === 'closed' && assembly.results" class="pdf-keep">
      <h2 class="pdf-section">{{ $t('meeting.assembly.summary') }}</h2>
      <AssemblyResults :assembly="assembly" attendance-only />
    </div>

    <div class="pdf-signatures">
      <div>
        <span class="pdf-label">{{ $t('meeting.assembly.sheet_certified') }}</span>
        <strong>{{ sheet.president?.name || assembly.bureau?.president || blank }}</strong>
        <template v-if="sheet.president">
          <img :src="sheet.president.image" alt="">
          <small>{{ $t('meeting.assembly.sheet_electronic', { date: $moment(sheet.president.date) }) }}</small>
        </template>
        <div v-else>{{ $t('meeting.assembly.signature') }}</div>
      </div>
    </div>
  </div>
</template>

<script>
import AssemblyHeader from '@/components/pdf/AssemblyHeader.vue'
import AssemblyResults from '@/components/AssemblyResults.vue'
import CondominiumService from '@/services/CondominiumService'
import SignatureService from '@/services/SignatureService'
import UIService from '@/services/UIService'
import { getName } from '@/utils/assembly'

/** Sheet to sign, or signed on a screen: until the assembly is closed, the presence of a co-owner is only proven by their signature. */
export default {
  name: 'AssemblyAttendanceSheet',
  components: {
    AssemblyHeader,
    AssemblyResults
  },
  data: () => ({
    hoa: undefined,
    assembly: undefined,
    sheet: undefined,
    blank: '........................................'
  }),
  computed: {
    participants () {
      return [...this.assembly.participants].sort((a, b) => getName(a.refs.owner).localeCompare(getName(b.refs.owner)))
    }
  },
  mounted: async function () {
    const { condoid, assemblyid } = this.$route.params
    try {
      const [hoa, assembly, sheet] = await Promise.all([CondominiumService.getCondoHOA(condoid), CondominiumService.getAssembly(condoid, assemblyid, true), SignatureService.callAssembly(condoid, assemblyid, 'get', '/sheet?images=true')])
      Object.assign(this, { hoa, assembly, sheet: sheet.electronic ? sheet : { people: [] } })
    } catch (error) {
      UIService.showRestError(error)
    }
  },
  methods: {
    getName,
    getSignature ({ owner, procuration, correspondence }) {
      return correspondence && !procuration ? undefined : this.sheet.people.find(({ person }) => person === (procuration || owner))?.signature
    },
    /** The missing ones are written by hand, on paper. */
    getAddress (person) {
      const address = person?.contact?.address
      return address?.street ? address.street + ', ' + address.postalcode + ' ' + address.city : (this.sheet.electronic ? '' : this.blank)
    }
  }
}
</script>
<style scoped>
.sheet {
  table-layout: fixed;
}

.paper td {
  height: 72px;
}

.person {
  width: 32%;
}

.votes {
  width: 10%;
}

.signature {
  width: 27%;
}
</style>
