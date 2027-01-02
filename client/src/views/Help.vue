<template>
  <div class="w-100">
    <h1 class="text-headline-large mb-5">{{ $t('menu.help') }}</h1>
    <p class="mb-4">{{ $t('help.intro') }}</p>
    <v-tabs v-model="kind" class="mb-4">
      <v-tab v-for="(list, name) in steps" :key="name" :value="name">{{ $t('help.' + name) }}</v-tab>
    </v-tabs>

    <v-text-field v-model="search" :label="$t('help.search')" prepend-inner-icon="mdi-magnify" clearable hide-details class="mb-6"></v-text-field>

    <template v-if="!words">
      <h4 class="text-title-large mb-2">{{ $t('help.start') }}</h4>
      <v-expansion-panels multiple class="mb-6">
        <v-expansion-panel v-for="(step, index) in steps[kind]" :key="step" :title="(index + 1) + '. ' + $t('help.' + step + '_title')" :text="$t('help.' + step + '_text')"></v-expansion-panel>
      </v-expansion-panels>
      <h4 class="text-title-large mb-2">{{ $t('help.questions') }}</h4>
    </template>

    <div v-for="{ name, topics } in groups" :key="name" class="mb-6">
      <h5 class="text-title-medium mb-2">{{ $t('help.groups.' + name) }}</h5>
      <v-expansion-panels multiple>
        <v-expansion-panel v-for="topic in topics" :key="topic.key" :title="$t('help.topics.' + topic.key + '.title')">
          <v-expansion-panel-text>
            <p>{{ $t('help.topics.' + topic.key + '.text') }}</p>
            <v-btn v-if="getLink(topic)" class="mt-3" variant="tonal" size="small" :to="getLink(topic)">{{ $t('help.open') }}</v-btn>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
    </div>
    <p v-if="groups.length === 0">{{ $t('help.nothing') }}</p>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'

const RENTALS = ['sci', 'owner']
// `kinds`: only for these ones. `link`: page of the condominium or company, for the managers and accountants with `audit`. `page`: any other page
const GROUPS = {
  accounts: [
    { key: 'keys', kinds: ['condo'], link: 'details' }, { key: 'fundings', kinds: ['condo'], link: 'expenses' }, { key: 'closing', kinds: ['condo'], link: 'accounting' }, { key: 'statements', kinds: ['condo'], link: 'accounting' },
    { key: 'result', kinds: RENTALS, link: 'result' }, { key: 'bank', link: 'bank', audit: true }, { key: 'invoices' }
  ],
  rentals: [
    { key: 'lease', kinds: RENTALS, link: 'rentals' }, { key: 'revision', kinds: RENTALS, link: 'rentals' }, { key: 'building', kinds: RENTALS, link: 'details?tab=properties' }, { key: 'joint', kinds: ['owner'], link: 'details?tab=associates' },
    { key: 'aid', kinds: RENTALS, link: 'rentals' }, { key: 'rural', kinds: RENTALS, link: 'rentals' }
  ],
  life: [
    { key: 'assembly', kinds: ['condo'], link: 'meeting' }, { key: 'sciassembly', kinds: ['sci'], link: 'meeting' }, { key: 'late', link: 'late', audit: true }, { key: 'matters', link: 'matters' },
    { key: 'sale', kinds: ['condo'], link: 'details' }, { key: 'jointestate', kinds: ['condo'], link: 'details' }, { key: 'halo' }
  ],
  professional: [{ key: 'activities' }, { key: 'website' }, { key: 'conversations' }],
  messages: [{ key: 'mail', link: 'mail', audit: true }, { key: 'signature' }, { key: 'modules' }],
  member: [{ key: 'balance', kinds: ['condo'], link: 'dashboard' }, { key: 'vote', kinds: ['condo', 'sci'], link: 'meeting' }, { key: 'report', link: 'matters' }],
  account: [{ key: 'security', page: '/user/security' }, { key: 'drive', page: '/user/drive' }, { key: 'data', page: '/user/data' }, { key: 'limits' }]
}

/** Without accents nor capitals. */
const simplify = text => (text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export default {
  name: 'Help',
  data: () => ({
    kind: 'condo',
    search: '',
    steps: {
      condo: ['hoa', 'estates', 'finance', 'share', 'follow', 'phone'],
      sci: ['company', 'properties', 'rents', 'operations', 'result', 'associates', 'follow', 'phone'],
      owner: ['owner', 'furnished', 'rents', 'seasonal', 'operations', 'taxes', 'follow', 'phone']
    }
  }),
  computed: {
    ...mapStores(useCondoStore),
    /** Kind of the last condominium or company which was opened */
    current () {
      return this.condoStore.isOwner ? 'owner' : (this.condoStore.isSCI ? 'sci' : 'condo')
    },
    words () {
      return simplify(this.search).trim()
    },
    groups () {
      const isFound = ({ key }) => {
        const text = simplify(this.$t('help.topics.' + key + '.title') + ' ' + this.$t('help.topics.' + key + '.text'))
        return this.words.split(/\s+/).every(word => text.includes(word))
      }
      return Object.entries(GROUPS).map(([name, topics]) => ({ name, topics: topics.filter(topic => (!topic.kinds || topic.kinds.includes(this.kind)) && isFound(topic)) })).filter(({ topics }) => topics.length > 0)
    }
  },
  created () {
    // Opened from the menu of an SCI
    this.kind = this.current
  },
  methods: {
    getLink ({ link, page, audit }) {
      const { id, hasReadPermission, canAudit } = this.condoStore
      return page || (link && id && this.kind === this.current && (audit ? canAudit : hasReadPermission) ? '/condominium/' + id + '/' + link : undefined)
    }
  }
}
</script>
