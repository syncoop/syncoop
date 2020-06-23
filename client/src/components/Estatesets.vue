<template>
  <div class="md-layout">
    <md-card v-for="estateset in estatesets" class="md-layout-item md-size-33 md-small-size-100" :key="estateset._id">
      <md-card-header>
        <md-card-header-text>
          <div class="md-title"><Address :address="estateset.address" /></div>
        </md-card-header-text>
        <md-card-media>
          <md-icon class="md-size-5x" v-if="estateset.type === 'house'">house</md-icon>
          <md-icon class="md-size-5x" v-else-if="estateset.type === 'parking'">direction_car</md-icon>
          <md-icon class="md-size-5x" v-else>business</md-icon>
        </md-card-media>
      </md-card-header>
      <md-card-actions>
        <md-button :href="getEstatesetLink(estateset._id)">{{ $t('form.view') }}</md-button>
      </md-card-actions>
    </md-card>

    <md-card class="md-layout-item md-size-33 md-small-size-100 md-primary">
      <md-card-header>
        <div class="md-title">{{ $t('estateset.new.title') }}</div>
      </md-card-header>
      <md-card-content>
        {{ $t('estateset.new.description') }}
      </md-card-content>
      <md-card-actions>
        <md-button href="/user/create/hoa">{{ $t('form.create') }}</md-button>
      </md-card-actions>
    </md-card>
  </div>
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
  },
  methods: {
    getEstatesetLink (estatesetid) {
      return '/condominium/' + this.condoid + '/estateset/' + estatesetid
    }
  }
}
</script>
