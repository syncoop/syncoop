<template>
    <v-select v-model="estate.estateset" :label="$t('estateset.title')"
      :items="estatesets" item-title="address.street" item-value="_id"></v-select>
</template>
<script>
import CondominiumService from '../../services/CondominiumService'
export default {
  name: 'CondoEstatesetsProperties',
  props: ['condoid', 'estate'],
  data: () => ({
    estatesets: []
  }),
  mounted: function () {
    CondominiumService.getEstatesets(this.condoid).then(
      (estatesets) => {
        this.estatesets = estatesets
      }
    )
  }
}
</script>
