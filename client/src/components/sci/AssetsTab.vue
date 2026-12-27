<template>
  <v-card>
    <v-card-text>{{ $t('sci.assets.help') }}</v-card-text>
    <v-table density="compact" v-if="assets.length > 0">
      <thead><tr><th>{{ $t('sci.label') }}</th><th>{{ $t('sci.assets.component') }}</th><th>{{ $t('sci.startdate') }}</th><th class="text-right">{{ $t('sci.assets.years') }}</th><th class="text-right">{{ $t('sci.assets.value') }}</th><th class="text-right">{{ $t('sci.assets.depreciation') }}</th><th class="text-right">{{ $t('sci.assets.net') }}</th><th></th></tr></thead>
      <tbody>
        <tr v-for="asset in assets" :key="asset._id">
          <td>{{ asset.label }}<div v-if="asset.disposaldate" class="text-medium-emphasis">{{ $t('sci.sold', { date: formatDay(asset.disposaldate) }) }}</div></td>
          <td>{{ $t('sci.assets.component_' + asset.component) }}</td><td>{{ formatDay(asset.startdate) }}</td><td class="text-right">{{ asset.years || '-' }}</td>
          <td class="text-right" v-for="key in ['value', 'depreciation', 'net']" :key="key"><MoneyValue :value="asset[key]" nomark /></td>
          <td class="text-right text-no-wrap" v-if="canWrite">
            <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(asset)"></v-btn>
            <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askRemoval(asset.label, '/asset/' + asset._id)"></v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>
    <v-card-actions v-if="canWrite">
      <v-btn color="primary" variant="text" :disabled="properties.length === 0" @click="suggest">{{ $t('sci.assets.suggest') }}</v-btn>
      <v-btn variant="text" @click="edit()">{{ $t('form.add') }}</v-btn>
    </v-card-actions>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import SCIService from '@/services/SCIService'
import { getPlace, getPlaceItems, readPlace } from '@/utils/place'
import sci, { getToday } from '@/utils/sci'

export default {
  name: 'AssetsTab',
  mixins: [sci],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    assets: [],
    keys: [],
    properties: []
  }),
  computed: {
    propertyItems () {
      return getPlaceItems(this.$t, this.properties, this.keys)
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        const [assets, properties, keys] = await Promise.all([this.get('/assets'), this.get('/properties'), SCIService.getShareKeys(this.condoid)])
        Object.assign(this, { assets, properties, keys })
      } catch (error) {
        this.showError(error)
      }
    },
    suggest () {
      this.openForm({
        title: this.$t('sci.assets.suggest'),
        text: this.$t('sci.assets.suggest_help'),
        fields: [
          { key: 'place', label: this.$t('sci.building.place'), type: 'select', items: this.propertyItems, required: true },
          { key: 'startdate', label: this.$t('sci.assets.startdate'), type: 'date', required: true },
          { key: 'land', label: this.$t('sci.land'), type: 'money', required: true },
          { key: 'building', label: this.$t('sci.assets.building'), type: 'money', required: true }
        ],
        values: { startdate: getToday() },
        save: ({ place, ...values }) => SCIService.post(this.condoid, '/components', { ...values, ...readPlace(place) })
      })
    },
    edit (asset = undefined) {
      this.openForm({
        title: this.$t('sci.assets.title'),
        fields: ({ component }) => [
          { key: 'label', label: this.$t('sci.label'), required: true },
          { key: 'place', label: this.$t('sci.building.place'), type: 'select', items: getPlaceItems(this.$t, this.properties, asset ? [] : this.keys) },
          { key: 'component', label: this.$t('sci.assets.component'), type: 'select', required: true, items: ['land', 'structure', 'facade', 'installations', 'fittings', 'furniture', 'other'].map(value => ({ value, label: this.$t('sci.assets.component_' + value) })) },
          { key: 'startdate', label: this.$t('sci.assets.startdate'), type: 'date', required: true },
          { key: 'value', label: this.$t('sci.assets.value'), type: 'money', required: true },
          ...(component === 'land' ? [] : [{ key: 'years', label: this.$t('sci.assets.years'), type: 'number', step: 1, required: true }]),
          { key: 'disposaldate', label: this.$t('sci.assets.disposaldate'), type: 'date' }
        ],
        values: { component: 'structure', startdate: getToday(), ...asset, place: getPlace(asset) },
        save: ({ place, property, ...values }) => {
          const body = { ...values, ...readPlace(place), years: values.component === 'land' ? 0 : values.years }
          return asset ? SCIService.put(this.condoid, '/asset/' + asset._id, body) : SCIService.post(this.condoid, '/asset', body)
        }
      })
    }
  }
}
</script>
