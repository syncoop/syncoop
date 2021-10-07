<template>
  <v-flex xs12>
    <v-layout row wrap child-flex justify-space-around>
      <v-flex xs12 sm5 v-for="condo in condos" :key="condo._id" class="ma-5">
        <v-card height="100%">
          <v-card-title>{{ condo.name }}</v-card-title>
          <v-card-subtitle>{{ condo.name }}</v-card-subtitle>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + condo._id)" text>{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>

      <v-flex xs12 sm5 class="ma-5" v-if="hoaid">
        <v-card height="100%">
          <v-card-title>{{ $t('condo.new.title') }}</v-card-title>
          <v-card-text>
            {{ $t('condo.new.description') }}
          </v-card-text>
          <v-card-actions>
            <v-btn @click="$router.push('/hoa/' + hoaid + '/create')" text>{{ $t('form.create') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
    </v-layout>
  </v-flex>
</template>

<script>
import HOAService from '../services/HOAService'
import CondominiumService from '../services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'Condominiums',
  props: ['hoaid'],
  data: () => ({
    condos: []
  }),
  mounted: function () {
    if (this.hoaid) {
      HOAService.getCondos(this.hoaid).then(
        (condos) => {
          this.condos = condos
        },
        error => {
          UIService.showRestError(error, this.$t('error.dataloading'))
        }
      )
    } else {
      CondominiumService.getAll().then(
        (condos) => {
          this.condos = condos
        },
        error => {
          UIService.showRestError(error, this.$t('error.dataloading'))
        }
      )
    }
  }
}
</script>
