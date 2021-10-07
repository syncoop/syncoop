<template>
  <div>
    <v-tabs>
      <v-tab href="#estates">
        {{ $t('condo.estatelist') }}
      </v-tab>
      <v-tab-item id="estates" key="estates">
        <Estates :condoid="$route.params.condoid" :estatesetid="$route.params.estatesetid" :readOnly="!$store.getters['condo/hasWritePermission']" />
      </v-tab-item>

      <v-tab href="#properties" v-if="$store.getters['condo/hasWritePermission']">
        {{ $t('form.properties') }}
      </v-tab>
      <v-tab-item id="properties" key="properties" v-if="$store.getters['condo/hasWritePermission']">
        <EstatesetForm :condoid="$route.params.condoid" :estatesetid="$route.params.estatesetid" />
      </v-tab-item>
    </v-tabs>
  </div>
</template>

<script>
import Estates from '../../components/Estates.vue'
import EstatesetForm from '../../components/form/EstatesetForm.vue'

export default {
  name: 'Estateset',
  components: {
    Estates,
    EstatesetForm
  }
}
</script>
