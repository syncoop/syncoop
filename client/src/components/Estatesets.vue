<template>
  <v-flex xs12>
    <v-layout row wrap child-flex justify-space-around>
      <v-flex xs12 sm5 v-for="estateset in estatesets" :key="estateset._id" class="ma-5">
        <v-card height="100%">
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title><Address :address="estateset.address" /></v-card-title>
            </div>
            <v-icon color="primary" size="15vh" v-if="estateset.type === 'house'">house</v-icon>
            <v-icon color="primary" size="15vh" v-else-if="estateset.type === 'parking'">direction_car</v-icon>
            <v-icon color="primary" size="15vh" v-else>business</v-icon>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + condoid + '/estateset/' + estateset._id)" text>{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>

      <v-flex xs12 sm5 class="ma-5">
        <v-card height="100%">
          <v-card-title>{{ $t('estateset.new.title') }}</v-card-title>
          <v-card-text>
            {{ $t('estateset.new.description') }}
          </v-card-text>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + condoid + '/estateset/create')" text>{{ $t('form.create') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
    </v-layout>
  </v-flex>
</template>

<script>
import CondominiumService from '../services/CondominiumService'
import Address from './Address.vue'

export default {
  name: 'CondoEstatesetsProperties',
  props: ['condoid'],
  components: {
    Address
  },
  data: () => ({
    estatesets: [],
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    CondominiumService.getEstatesets(this.condoid).then(
      (estatesets) => {
        this.estatesets = estatesets
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
