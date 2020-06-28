<template>
  <div class="md-layout-item md-small-size-100">
    <ValidationProvider :name="$t('estateset.title')" v-slot="{ errors }">
      <md-field :class="{ 'md-invalid': errors[0] }">
        <label for="estateset">{{ $t('estateset.title') }}</label>
        <md-select name="estateset" id="estateset" v-model="estate.estateset">
          <md-option v-for="estateset in estatesets" :key="estateset._id" :value="estateset._id">{{ estateset.address.street }}, {{ estateset.address.city }}</md-option>
        </md-select>
        <span class="md-error" v-if="errors[0]">{{ errors[0] }}</span>
      </md-field>
    </ValidationProvider>
  </div>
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
