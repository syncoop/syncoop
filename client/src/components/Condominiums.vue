<template>
  <v-flex xs12>
    <v-layout row wrap child-flex justify-space-between>
      <v-flex xs12 sm5 v-for="condo in condos" :key="condo._id">
        <v-card>
          <v-card-title>{{ condo.name }}</v-card-title>
          <v-card-subtitle>{{ condo.name }}</v-card-subtitle>
          <v-card-actions>
            <v-btn @click="$router.push('/condominium/' + condo._id)" text>{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>

      <v-flex xs12 sm5>
        <v-card class="md-layout-item md-size-20 md-small-size-50 md-primary">
          <v-card-title>{{ $t('condo.new.title') }}</v-card-title>
          <v-card-text>
            {{ $t('condo.new.description') }}
          </v-card-text>
          <v-card-actions>
            <v-btn @click="$router.push('/hoa/' + hoaid + '/create')">{{ $t('form.create') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>
    </v-layout>

    <v-snackbar v-model="showError">{{ $t('error.dataloading') }}<br />{{ latestError }}</v-snackbar>
  </v-flex>
</template>

<script>
import HOAService from '../services/HOAService'

export default {
  name: 'Condominiums',
  props: ['hoaid'],
  data: () => ({
    condos: [],
    showError: false,
    latestError: null
  }),
  mounted: function () {
    HOAService.getCondos(this.hoaid).then(
      (condos) => {
        this.condos = condos
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
