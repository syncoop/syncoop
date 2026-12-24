<template>
  <div class="w-100">
    <v-row justify="space-around">
      <v-col cols="12" sm="5" v-for="estateset in estatesets" :key="estateset._id">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title><Address :address="estateset.address" /></v-card-title>
            </div>
            <v-icon color="primary" size="15vh" v-if="estateset.type === 'house'">mdi-home</v-icon>
            <v-icon color="primary" size="15vh" v-else-if="estateset.type === 'parking'">mdi-car</v-icon>
            <v-icon color="primary" size="15vh" v-else>mdi-office-building</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + condoid + '/estateset/' + estateset._id)" variant="text">{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>

      <v-col cols="12" sm="5" v-if="!readOnly">
        <v-card height="100%">
          <v-card-title>{{ $t('estateset.new.title') }}</v-card-title>
          <v-card-text>
            {{ $t('estateset.new.description') }}
          </v-card-text>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + condoid + '/estateset/create')" variant="text">{{ $t('form.create') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>

<script>
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'
import Address from './Address.vue'

export default {
  name: 'CondoEstatesetsProperties',
  props: ['condoid', 'readOnly'],
  components: {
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
