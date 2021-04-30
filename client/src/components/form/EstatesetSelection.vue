<template>
    <validation-provider :name="$t('estateset.title')" v-slot="{ errors }">
      <v-select v-model="estate.estateset" :label="$t('estateset.title')"
        :items="estatesets" item-text="address.street + ', ' + address.city" item-value="_id" :error-messages="errors"></v-select>
    </validation-provider>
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
