<template>
  <div class="w-100">
    <h3 class="text-display-small mb-5">{{ $t('hoa.title') }}</h3>
    <v-row justify="space-around">
      <v-col cols="12" sm="5" v-for="hoa in hoas" :key="hoa._id">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ hoa.name }}</v-card-title>
              <v-card-subtitle>{{ hoa.name }}</v-card-subtitle>
            </div>
          </div>
          <v-card-actions>
            <v-btn @click="$router.push('/hoa/' + hoa._id + '/dashboard')" variant="text">{{ $t('form.view') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>

      <v-col cols="12" sm="5">
        <v-card height="100%">
          <div class="d-flex flex-nowrap justify-space-between">
            <div>
              <v-card-title>{{ $t('hoa.new.title') }}</v-card-title>
            </div>
          </div>
          <v-card-text>
            {{ $t('hoa.new.description') }}
          </v-card-text>
          <v-card-actions>
            <v-btn @click="$router.push('/user/create/hoa')" variant="text">{{ $t('form.create') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>

<script>
import HOAService from '../services/HOAService'
import UIService from '@/services/UIService'

export default {
  name: 'HOAs',
  data: () => ({
    hoas: []
  }),
  mounted: function () {
    HOAService.getHOAs().then(
      (hoas) => {
        this.hoas = hoas
      },
      error => {
        UIService.showRestError(error, this.$t('error.dataloading'))
      }
    )
  }
}
</script>
