<template>
    <v-select v-model="estate.estateset" clearable :label="$t('estateset.title')"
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
        if (!this.estate._id && this.estate.estateset === undefined && estatesets.length === 1) {
          this.estate.estateset = estatesets[0]._id
        }
      }
    )
  }
}
</script>
