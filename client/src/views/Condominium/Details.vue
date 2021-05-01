<template>
  <div>
    <v-tabs>
      <v-tab href="#estates">
        {{ $t('condo.estatelist') }}
      </v-tab>
      <v-tab-item id="estates" key="estates">
        <Estates :condoid="$route.params.condoid" />
      </v-tab-item>

      <v-tab href="#estatesets">
        {{ $t('condo.estatesetlist') }}
      </v-tab>
      <v-tab-item id="estatesets" key="estatesets">
        <Estatesets :condoid="$route.params.condoid" />
      </v-tab-item>

      <v-tab href="#properties">
        {{ $t('form.properties') }}
      </v-tab>
      <v-tab-item id="properties" key="properties">
        <CondoForm :condoid="$route.params.condoid" />
      </v-tab-item>
    </v-tabs>
  </div>
</template>

<script>
import Estates from '../../components/Estates.vue'
import Estatesets from '../../components/Estatesets.vue'
import CondoForm from '../../components/form/CondominiumForm.vue'

export default {
  name: 'CondoDetails',
  components: {
    Estates,
    Estatesets,
    CondoForm
  }
}
</script>
