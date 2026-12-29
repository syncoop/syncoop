<template>
  <v-btn v-if="enabled" variant="text" color="primary" size="small" prepend-icon="mdi-map-marker-outline" @click="show">
    {{ $t('module.kinds.locality') }}
  </v-btn>
  <v-dialog v-model="open" max-width="640">
    <v-card>
      <v-card-title>{{ $t('module.kinds.locality') }}</v-card-title>
      <v-card-text>
        <v-progress-linear v-if="!info" indeterminate />
        <p v-else-if="info.reason">{{ $t('sci.market.' + info.reason) }}</p>
        <template v-else-if="info.town">
          <h4>{{ info.town.name }} · INSEE {{ info.town.code }}</h4>
          <p>{{ [info.town.epci, info.town.department, info.town.region].filter(Boolean).join(' · ') }}</p>
          <p v-if="info.town.population != null">
            {{ $t('sci.market.inhabitants', { count: info.town.population.toLocaleString($i18n.locale) }) }}
            <span v-if="info.town.area > 0"> · {{ info.town.area.toLocaleString($i18n.locale, { maximumFractionDigits: 2 }) }} km²</span>
          </p>
          <template v-if="info.hazards !== undefined">
            <v-divider class="my-4" />
            <h4 class="mb-1">
              <a href="https://www.georisques.gouv.fr/" target="_blank" rel="noopener noreferrer">
                Géorisques <v-icon icon="mdi-open-in-new" size="15" />
              </a>
            </h4>
            <p class="text-body-small text-medium-emphasis mb-3">{{ $t('sci.market.townScope') }}</p>
            <div v-if="info.hazards?.length" class="hazards">
              <component :is="risk.details.length ? 'details' : 'div'" v-for="risk in info.hazards" :key="risk.title" class="hazard">
                <component :is="risk.details.length ? 'summary' : 'div'" class="hazard-title">
                  <v-avatar :color="symbol(risk.title).color" variant="tonal" size="36">
                    <v-icon :icon="symbol(risk.title).icon" size="22" />
                  </v-avatar>
                  <span class="text-body-2 font-weight-medium">{{ risk.title }}</span>
                  <v-icon v-if="risk.details.length" class="chevron ms-auto" icon="mdi-chevron-down" size="18" />
                </component>
                <ul v-if="risk.details.length" class="text-body-small">
                  <li v-for="detail in risk.details" :key="detail">{{ detail }}</li>
                </ul>
              </component>
            </div>
            <p v-else>{{ $t('sci.market.noHazardsData') }}</p>
          </template>
        </template>
        <p v-else-if="!info.sources">{{ $t('sci.market.unknownTown') }}</p>
        <NearbyData v-if="info?.sources" :location="info.location" :sources="info.sources" :condoid="condoid" :target="target" />
      </v-card-text>
      <v-card-actions><v-spacer /><v-btn @click="open = false">{{ $t('form.close') }}</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import NearbyData from './NearbyData.vue'
import ConnectorService from '@/services/ConnectorService'

const symbols = [
  [/inondation|crue|submersion/i, 'mdi-waves', 'blue'],
  [/terrain|minier|argile|cavité/i, 'mdi-landslide', 'brown'],
  [/séisme|sismique/i, 'mdi-pulse', 'deep-purple'],
  [/atmosph|tempête|cyclone/i, 'mdi-weather-windy', 'cyan'],
  [/industriel/i, 'mdi-factory', 'indigo'],
  [/transport/i, 'mdi-truck-outline', 'teal'],
  [/engins de guerre/i, 'mdi-bomb', 'blue-grey'],
  [/feu|incendie/i, 'mdi-fire', 'deep-orange'],
  [/nucléaire|radon/i, 'mdi-radioactive', 'purple'],
  [/barrage|digue/i, 'mdi-water-outline', 'blue'],
  [/avalanche/i, 'mdi-snowflake', 'light-blue']
]

// Share only the in-flight availability request across cards of the same SCI.
const pending = new Map()
function availability (condoid) {
  if (!pending.has(condoid)) {
    pending.set(condoid, ConnectorService.call(condoid, 'get', '/market/locality/enabled')
      .finally(() => pending.delete(condoid)))
  }
  return pending.get(condoid)
}

export default {
  name: 'PropertyLocality',
  components: { NearbyData },
  props: { condoid: String, target: String },
  data: () => ({ enabled: false, open: false, info: null, loading: false }),
  async mounted () {
    try {
      this.enabled = (await availability(this.condoid)).enabled
    } catch {
      this.enabled = false
    }
  },
  methods: {
    symbol (title) {
      const [, icon, color] = symbols.find(([match]) => match.test(title)) || [null, 'mdi-map-marker-outline', 'primary']
      return { icon, color }
    },
    async show () {
      this.open = true
      if (this.loading) return
      this.loading = true
      this.info = null
      try {
        this.info = await ConnectorService.call(this.condoid, 'get', '/market/' + this.target + '/locality')
      } catch {
        this.info = { reason: 'unavailable' }
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.hazards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
  align-items: start;
  gap: 10px;
}
.hazard {
  border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  overflow-wrap: anywhere;
}
.hazard-title {
  display: flex;
  gap: 10px;
  align-items: center;
  min-height: 72px;
  padding: 12px;
}
summary {
  cursor: pointer;
  list-style: none;
  border-radius: inherit;
}
summary::-webkit-details-marker { display: none; }
summary:hover, details[open] summary { background: rgba(var(--v-theme-on-surface), 0.05); }
details[open] .chevron { transform: rotate(180deg); }
ul { padding: 10px 12px 12px 28px; }
li + li { margin-top: 6px; }
</style>
