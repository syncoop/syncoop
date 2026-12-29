<template>
  <section class="mt-4">
    <v-divider class="mb-3" />
    <h4><v-icon icon="mdi-map-marker-radius-outline" /> {{ $t('sci.market.atAddress') }}</h4>
    <p class="text-body-small my-2">{{ sources.map(source => source.name).join(' · ') }}</p>
    <p v-if="!location">{{ $t('sci.market.missingLocation') }}</p>
    <template v-else-if="!result?.values">
      <p class="font-weight-medium">{{ location }}</p>
      <p class="text-body-small text-medium-emphasis">{{ $t('sci.market.sharing') }}</p>
      <v-btn class="my-2" variant="tonal" color="primary" :loading="loading" @click="load">{{ $t('sci.market.lookup') }}</v-btn>
      <p v-if="result?.reason">{{ $t('sci.market.' + result.reason) }}</p>
    </template>
    <template v-else>
      <p class="font-weight-medium">{{ result.label }}</p>
      <p class="text-body-small text-medium-emphasis mb-2">{{ $t('sci.market.pointScope') }}</p>
      <v-expansion-panels variant="accordion" multiple>
        <v-expansion-panel v-for="source in sources" :key="source.id">
          <v-expansion-panel-title>
            <v-icon class="me-2" :icon="icons[source.id]" /> {{ source.name }}
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <p v-if="!values[source.id]">{{ $t('sci.market.unavailable') }}</p>
            <p v-else-if="values[source.id].length === 0">{{ $t('sci.market.noData') }}</p>
            <template v-else-if="source.id === 'dpe'">
              <p class="text-body-small">{{ $t('sci.market.dpeScope') }}</p>
              <div v-for="row in values.dpe" :key="row.id" class="my-2">
                <v-chip size="small" :color="grades[row.energy]">DPE {{ row.energy || '—' }}</v-chip>
                <v-chip size="small" class="mx-1">GES {{ row.emissions || '—' }}</v-chip>
                <span v-if="row.area">{{ row.area }} m²</span>
                <div class="text-body-small">{{ row.date }} · {{ row.id }}</div>
              </div>
            </template>
            <template v-else-if="source.id === 'cadastre'">
              <p v-for="parcel in values.cadastre" :key="parcel.id">
                {{ $t('sci.market.parcel') }} {{ parcel.section }} {{ parcel.number }} · {{ parcel.id }}
                <strong v-if="parcel.area != null"> · {{ parcel.area }} m²</strong>
              </p>
            </template>
            <template v-else-if="source.id === 'urbanisme'">
              <div v-for="key in ['zones', 'easements']" :key="key" class="mb-2">
                <strong>{{ $t('sci.market.' + key) }}</strong>
                <p v-if="!values.urbanisme[key]?.length">{{ values.urbanisme[key] ? $t('sci.market.noData') : $t('sci.market.unavailable') }}</p>
                <p v-for="line in values.urbanisme[key]" :key="line">{{ line }}</p>
              </div>
            </template>
            <template v-else-if="source.id === 'proximite'">
              <p class="text-body-small mb-2">{{ $t('sci.market.distance') }}</p>
              <div v-for="(row, i) in values.proximite" :key="i" class="d-flex justify-space-between ga-2 my-1">
                <span>{{ row.name || row.category }}<small v-if="row.name && row.name !== row.category"> · {{ row.category }}</small></span>
                <strong class="text-no-wrap">{{ row.distance }} m</strong>
              </div>
            </template>
            <a class="text-body-small" :href="source.website" target="_blank" rel="noopener noreferrer">{{ source.name }} ↗</a>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
    </template>
  </section>
</template>

<script>
import ConnectorService from '@/services/ConnectorService'

export default {
  name: 'NearbyData',
  props: { location: String, sources: Array, condoid: String, target: String },
  data: () => ({
    loading: false,
    result: null,
    icons: { dpe: 'mdi-lightning-bolt-outline', cadastre: 'mdi-vector-polygon', urbanisme: 'mdi-city-variant-outline', proximite: 'mdi-map-search-outline' },
    grades: { A: 'green', B: 'light-green', C: 'lime', D: 'yellow', E: 'amber', F: 'orange', G: 'red' }
  }),
  computed: {
    values () { return this.result?.values }
  },
  methods: {
    async load () {
      this.loading = true
      try {
        this.result = await ConnectorService.call(this.condoid, 'get', '/market/' + this.target + '/nearby')
      } catch {
        this.result = { reason: 'unavailable' }
      } finally {
        this.loading = false
      }
    }
  }
}
</script>
