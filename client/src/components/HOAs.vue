<template>
  <v-flex xs12>
    <h3 class="v-heading text-h3 mb-5">{{ $t('hoa.title') }}</h3>
    <v-layout row wrap child-flex justify-space-around>
      <v-flex xs12 sm5 v-for="hoa in hoas" :key="hoa._id" class="ma-5">
        <v-card height="100%">
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ hoa.name }}</v-card-title>
              <v-card-subtitle>{{ hoa.name }}</v-card-subtitle>
            </div>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/hoa/' + hoa._id + '/dashboard')" text>{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-flex>

      <v-flex xs12 sm5 class="ma-5">
        <v-card height="100%">
          <div class="d-flex flex-no-wrap justify-space-between">
            <div>
              <v-card-title>{{ $t('hoa.new.title') }}</v-card-title>
            </div>
          </div>
          <v-card-text>
            {{ $t('hoa.new.description') }}
          </v-card-text>
          <v-card-actions>
            <v-btn @click="$router.push('/user/create/hoa')" text>{{ $t('form.create') }}</v-btn>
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
  name: 'HOAs',
  data: () => ({
    hoas: [],
    showError: false,
    latestError: null
  }),
  mounted: function () {
    HOAService.getHOAs().then(
      (hoas) => {
        this.hoas = hoas
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
