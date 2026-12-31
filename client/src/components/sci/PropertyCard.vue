<template>
  <v-card height="100%">
    <BuildingPicture :condoid="condoid" :target="property._id" :picture="picture" :search="search && !!property.address" :canWrite="canWrite" @change="$emit('change')" />
    <v-card-title>{{ property.label }}</v-card-title>
    <v-card-subtitle>{{ $t('sci.type_' + property.type) }}<template v-if="property.area"> - {{ property.area }} m²</template><template v-if="part"> - {{ $t('sci.building.part', { part }) }}</template></v-card-subtitle>
    <v-card-text>
      <div v-if="property.address && (!property.building || property.ownaddress)">{{ property.address.street }}, {{ property.address.postalcode }} {{ property.address.city }}</div>
      <div v-if="property.energyclass">{{ $t('sci.energyclass') }}: {{ property.energyclass }}</div>
      <div v-if="property.tourism">{{ $t('sci.seasonal.tourist') }}<template v-if="property.tourism.number"> - {{ property.tourism.number }}</template></div>
      <div v-if="property.purchasedate">{{ $t('sci.purchasedate') }} · {{ formatDay(property.purchasedate) }}</div>
      <PropertyMarket :key="JSON.stringify(property)" :condoid="condoid" :target="property._id" :can-estimate="canWrite">
        <template v-if="property.purchaseprice" #default>
          <span>{{ $t('sci.purchaseprice') }} · {{ property.purchaseprice.toLocaleString($i18n.locale) }} €</span>
        </template>
      </PropertyMarket>
      <div v-if="property.link?.annexes?.length">{{ $t('sci.linkedAnnexes', property.link.annexes.length) }}</div>
      <div v-else-if="property.link">{{ $t('sci.linked') }}</div>
      <div v-if="property.saledate">{{ $t('sci.sold', { date: formatDay(property.saledate) }) }}</div>
      <PrivateFiles kind="property" :target="property" :files="privateFiles" @change="$emit('files')" @owners="$emit('owners')" />
    </v-card-text>
    <v-card-actions v-if="canWrite">
      <v-btn variant="text" @click="$emit('edit')">{{ $t('form.edit') }}</v-btn>
      <v-btn variant="text" @click="$emit('remove')">{{ $t('form.remove') }}</v-btn>
    </v-card-actions>
  </v-card>
</template>

<script>
import PrivateFiles from './PrivateFiles.vue'
import PropertyMarket from '@/components/PropertyMarket.vue'
import BuildingPicture from '@/components/BuildingPicture.vue'
import { formatDay } from '@/utils/sci'

export default {
  name: 'PropertyCard',
  components: {
    PrivateFiles,
    PropertyMarket,
    BuildingPicture
  },
  props: {
    condoid: { type: String, required: true },
    property: { type: Object, required: true },
    picture: { type: Object, default: undefined },
    part: { type: Number, default: undefined }, // Percent of its building
    search: Boolean,
    privateFiles: Object,
    canWrite: Boolean
  },
  emits: ['owners', 'files', 'change', 'edit', 'remove'],
  methods: {
    formatDay
  }
}
</script>
