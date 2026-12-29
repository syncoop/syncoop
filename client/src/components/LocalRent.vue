<template>
  <tr>
    <th>{{ $t('sci.market.referenceRent') }}</th>
    <td>
      <div class="d-flex align-center flex-wrap ga-2 py-1">
        <strong v-if="rent.monthly">{{ money(rent.monthly) }}/{{ $t('sci.market.month') }}</strong>
        <span>{{ money(rent.rate) }}/m²</span>
        <v-btn variant="text" color="primary" size="small" @click="open = true">{{ $t('sci.market.details') }}</v-btn>
      </div>
      <v-dialog v-model="open" max-width="520">
        <v-card>
          <v-card-title>{{ $t('sci.market.referenceRent') }}</v-card-title>
          <v-card-text>
            <p class="text-title-large">{{ money(rent.rate) }}/m² <span v-if="rent.monthly">· {{ money(rent.monthly) }}/{{ $t('sci.market.month') }}</span></p>
            <p v-if="rent.monthly && current > 0">{{ $t('sci.market.rentDifference', { amount: money(current), difference }) }}</p>
            <p v-if="rent.sources.length > 1" class="mt-2">{{ $t('sci.market.rentMean') }}</p>
            <section v-for="source in rent.sources" :key="source.id" class="mt-4">
              <v-divider class="mb-3" />
              <div class="d-flex justify-space-between flex-wrap ga-2">
                <strong v-if="source.count">Syncoop · {{ $t('sci.market.rentPeers', { count: source.count }) }}</strong>
                <a v-else href="https://www.observatoires-des-loyers.org/" target="_blank" rel="noopener noreferrer">Observatoires locaux des loyers</a>
                <strong>{{ money(source.rate) }}/m²</strong>
              </div>
              <p v-if="source.count" class="text-body-small">{{ $t('sci.market.rentRules') }}</p>
              <p v-else class="text-body-small">{{ source.name }} · {{ source.year }} · {{ $t('sci.market.' + source.segment) }} · {{ $t('sci.market.median') }}</p>
            </section>
          </v-card-text>
          <v-card-actions><v-spacer /><v-btn @click="open = false">{{ $t('form.close') }}</v-btn></v-card-actions>
        </v-card>
      </v-dialog>
    </td>
  </tr>
</template>

<script>
export default {
  name: 'LocalRent',
  props: { rent: { type: Object, required: true }, current: Number },
  data: () => ({ open: false }),
  computed: {
    difference () {
      return (this.current / this.rent.monthly - 1).toLocaleString(this.$i18n.locale, { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1 })
    }
  },
  methods: {
    money (value) { return value.toLocaleString(this.$i18n.locale, { style: 'currency', currency: 'EUR' }) }
  }
}
</script>
