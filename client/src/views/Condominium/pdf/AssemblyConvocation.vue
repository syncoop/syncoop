<template>
  <!-- The identifier tells the server that the page is complete -->
  <div id="convocation" class="w-100" v-if="assembly && hoa && estatesets">
    <template v-for="(participant, index) in participants" :key="participant.owner">
      <section :class="{ page: index > 0 }">
        <!-- The first one is in the layout -->
        <img v-if="index > 0" src="../../../assets/img/logo_48x.png" alt="Syncoop" class="d-block mb-9">
        <v-row>
          <v-col>
            {{ hoa.name }}<br />
            {{ hoa.address?.street }}<br />
            {{ hoa.address?.postalcode }} {{ hoa.address?.city }}
          </v-col>
          <v-col class="recipient">
            <strong>{{ getName(participant.refs.owner) }}</strong><br />
            {{ participant.refs.owner?.contact?.address?.street }}<br />
            {{ participant.refs.owner?.contact?.address?.postalcode }} {{ participant.refs.owner?.contact?.address?.city }}
          </v-col>
        </v-row>
        <p class="my-6">{{ [hoa.address?.city, $date(new Date())].filter(Boolean).join(', ') }}</p>
        <h1 class="text-title-large mb-4">{{ $t('meeting.assembly.letter_subject') }} - {{ condo.name }}</h1>
        <p>{{ $t('meeting.assembly.letter_intro', { type: $t('meeting.assembly.' + assembly.type) }) }}</p>
        <v-table density="compact" class="mb-4">
          <tbody>
            <tr><th>{{ $t('meeting.assembly.date') }}</th><td>{{ $datetime(assembly.date) }}</td></tr>
            <tr><th>{{ $t('meeting.assembly.place') }}</th><td>{{ assembly.place || blank }}</td></tr>
            <tr><th>{{ $t('meeting.assembly.letter_buildings') }}</th><td>{{ addresses }}</td></tr>
            <tr><th>{{ $t('meeting.assembly.votes') }}</th><td>{{ $t('meeting.assembly.votecount', { count: participant.weight, total: assembly.totalweight }) }}</td></tr>
          </tbody>
        </v-table>

        <h2 class="text-title-large mb-2">{{ $t('meeting.assembly.agenda') }}</h2>
        <div v-for="{ item, section } in items" :key="item._id" class="keep mb-3">
          <strong>{{ section }} {{ item.label }}</strong> ({{ $t('meeting.assembly.majority_' + item.majority) }})
          <p class="text mb-0">{{ item.description }}</p>
        </div>

        <div class="keep">
          <h2 class="text-title-large mt-6 mb-2">{{ $t('meeting.assembly.consultation') }}</h2>
          <p class="text">{{ assembly.consultation || blank }}</p>
          <p class="mt-6">{{ $t(isFrench ? 'meeting.assembly.letter_absent_fr' : 'meeting.assembly.letter_absent') }}</p>
          <p v-if="isFrench" class="mt-6"><small>{{ $t('notice.paper_fr') }}</small></p>
          <p class="mt-6 signature">{{ hoa.name }}<br />{{ $t('meeting.assembly.signature') }}</p>
        </div>
      </section>

      <section class="page">
        <h1 class="text-headline-small text-center mb-6">{{ $t('meeting.assembly.procuration') }}</h1>
        <p>{{ $t('meeting.assembly.letter_procuration', { name: getName(participant.refs.owner), condo: condo.name, buildings: addresses }) }}</p>
        <p class="my-6">{{ $t('meeting.assembly.letter_representative') }} {{ blank }}{{ blank }}</p>
        <p class="my-6">{{ $t('user.email') }}: {{ blank }}{{ blank }}</p>
        <p>{{ $t('meeting.assembly.letter_mandate', { label: assembly.label, date: $datetime(assembly.date), place: assembly.place || blank }) }}</p>
        <p class="mt-6">{{ $t('meeting.assembly.letter_done') }}</p>
        <p class="mt-4 signature">{{ $t('meeting.assembly.letter_goodfor') }}</p>
        <p v-if="isFrench" class="mt-6"><small>{{ $t('meeting.assembly.letter_limits_fr') }}</small></p>
      </section>

      <CorrespondenceVoteForm v-if="isFrench" class="page" :assembly="assembly" :items="items" :owner="participant.refs.owner" :hoa="hoa" :addresses="addresses" />
    </template>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CorrespondenceVoteForm from '@/components/CorrespondenceVoteForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName, getSections } from '@/utils/assembly'

/** One letter by co-owner, each with its procuration, and in France with the form to vote by correspondence. */
export default {
  name: 'AssemblyConvocation',
  components: {
    CorrespondenceVoteForm
  },
  data: () => ({
    condo: {},
    hoa: undefined,
    assembly: undefined,
    estatesets: undefined,
    blank: '........................................'
  }),
  computed: {
    ...mapStores(useCondoStore),
    isFrench () {
      return this.assembly.region === 'fr'
    },
    addresses () {
      return this.estatesets.map(({ address }) => address).filter(Boolean).map(({ street, postalcode, city }) => street + ', ' + postalcode + ' ' + city).join(' ; ')
    },
    participants () {
      // A letter sent apart only contains the one of its recipient
      const { owner } = this.$route.query
      return this.assembly.participants.filter(participant => !owner || participant.owner === owner).sort((a, b) => getName(a.refs.owner).localeCompare(getName(b.refs.owner)))
    },
    items () {
      const sections = getSections(this.assembly.agenda)
      return this.assembly.agenda.map((item, index) => ({ item, section: sections[index] })).filter(({ item }) => item.state === 'opened')
    }
  },
  mounted: function () {
    const { condoid, assemblyid } = this.$route.params
    this.condo = this.condoStore.getCondo
    CondominiumService.getCondoHOA(condoid).then((hoa) => {
      this.hoa = hoa
    }, UIService.showRestError)
    CondominiumService.getEstatesets(condoid).then((estatesets) => {
      this.estatesets = estatesets
    }, UIService.showRestError)
    CondominiumService.getAssembly(condoid, assemblyid, true).then((assembly) => {
      this.assembly = assembly
    }, UIService.showRestError)
  },
  methods: {
    getName
  }
}
</script>
<style scoped>
.page {
  break-before: page;
}

.keep {
  break-inside: avoid;
}

h1,
h2 {
  break-after: avoid;
}

.text {
  white-space: pre-line;
}

.recipient {
  padding-top: 40px;
}

.signature {
  min-height: 80px;
}
</style>
