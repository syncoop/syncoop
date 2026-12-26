<template>
  <div class="card-grid py-4">
    <LinkCard v-for="estateset in estatesets" :key="estateset._id" :icon="{ house: 'mdi-home', parking: 'mdi-car' }[estateset.type] || 'mdi-office-building'" :to="'/condominium/' + condoid + '/estateset/' + estateset._id">
      <template v-slot:title><Address :address="estateset.address" /></template>
    </LinkCard>
    <LinkCard v-if="!readOnly" :title="$t('estateset.new.title')" :text="$t('estateset.new.description')" icon="mdi-plus" :to="'/condominium/' + condoid + '/estateset/create'" :action="$t('form.create')" />
  </div>
</template>

<script>
import LinkCard from '@/components/LinkCard.vue'
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'
import Address from './Address.vue'

export default {
  name: 'CondoEstatesetsProperties',
  props: ['condoid', 'readOnly'],
  components: {
    LinkCard,
    Address
  },
  data: () => ({
    estatesets: [],
    showSuccess: false,
    sending: false
  }),
  mounted: function () {
    CondominiumService.getEstatesets(this.condoid).then(
      (estatesets) => {
        this.estatesets = estatesets
      },
      UIService.showRestError
    )
  }
}
</script>
