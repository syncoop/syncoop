<template>
  <!-- The identifier tells the server that the page is complete -->
  <div id="attendancesheet" class="w-100" v-if="assembly && hoa">
    <v-row>
      <v-col>
        {{ hoa.name }}<br />
        {{ hoa.address?.street }}<br />
        {{ hoa.address?.postalcode }} {{ hoa.address?.city }}
      </v-col>
      <v-col class="text-right"><strong>{{ condo.name }}</strong></v-col>
    </v-row>

    <h1 class="text-headline-medium text-center my-6">{{ $t('meeting.assembly.attendancesheet') }}<br />{{ assembly.label }}</h1>
    <p>{{ $t('meeting.assembly.' + assembly.type) }}, {{ $datetime(assembly.date) }}<template v-if="assembly.place">, {{ assembly.place }}</template></p>

    <table class="mt-4">
      <thead>
        <tr>
          <th class="person">{{ $t('estate.owner') }}</th>
          <th class="votes">{{ $t('meeting.assembly.votes') }}</th>
          <th>{{ $t('meeting.assembly.sheet_attendance') }}</th>
          <th class="signature">{{ $t('meeting.assembly.signature') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="participant in participants" :key="participant.owner">
          <td><strong>{{ getName(participant.refs.owner) }}</strong><br />{{ getAddress(participant.refs.owner) }}</td>
          <td class="votes">{{ participant.weight }}</td>
          <td>
            <template v-if="participant.procuration"><strong>{{ getName(participant.refs.procuration) }}</strong><br />{{ getAddress(participant.refs.procuration) }}</template>
            <template v-else-if="participant.correspondence">{{ $t('meeting.assembly.correspondence_received', { date: $date(participant.correspondence + 'T00:00') }) }}</template>
            <template v-else-if="assembly.state === 'closed'">{{ $t(participant.attend ? 'meeting.assembly.present' : 'meeting.assembly.absent') }}</template>
          </td>
          <td></td>
        </tr>
      </tbody>
    </table>
    <!-- With the estates without owner -->
    <p class="mt-4"><strong>{{ $t('meeting.assembly.total') }}: {{ assembly.totalweight }}</strong></p>

    <p class="certified mt-6">{{ $t('meeting.assembly.sheet_certified') }} {{ assembly.bureau?.president || blank }}<br />{{ $t('meeting.assembly.signature') }}</p>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName } from '@/utils/assembly'

/** Sheet to sign: until the assembly is closed, the presence of a co-owner is only proven by their signature. */
export default {
  name: 'AssemblyAttendanceSheet',
  data: () => ({
    condo: {},
    hoa: undefined,
    assembly: undefined,
    blank: '........................................'
  }),
  computed: {
    ...mapStores(useCondoStore),
    participants () {
      return [...this.assembly.participants].sort((a, b) => getName(a.refs.owner).localeCompare(getName(b.refs.owner)))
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
    getName,
    /** The missing ones are written by hand. */
    getAddress (person) {
      const address = person?.contact?.address
      return address?.street ? address.street + ', ' + address.postalcode + ' ' + address.city : this.blank
    }
  }
}
</script>
<style scoped>
table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

th,
td {
  border: 1px solid black;
  padding: 6px;
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}

td {
  height: 70px;
}

tr,
.certified {
  break-inside: avoid;
}

.person {
  width: 32%;
}

.votes {
  width: 10%;
  text-align: right;
}

.signature {
  width: 26%;
}

.certified {
  min-height: 110px;
}
</style>
