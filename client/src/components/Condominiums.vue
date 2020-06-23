<template>
  <div>
    <div class="md-layout">
      <md-card v-for="condo in condos" class="md-layout-item md-size-20 md-small-size-50" :key="condo._id">
        <md-card-header>
          <md-card-header-text>
            <div class="md-title">{{ condo.name }}</div>
            <div class="md-subhead">{{ condo.name }}</div>
          </md-card-header-text>
        </md-card-header>
        <md-card-actions>
          <md-button :href="getCondoLink(condo._id)">{{ $t('form.view') }}</md-button>
        </md-card-actions>
      </md-card>

      <md-card class="md-layout-item md-size-20 md-small-size-50 md-primary">
        <md-card-header>
          <div class="md-title">{{ $t('condo.new.title') }}</div>
        </md-card-header>
        <md-card-content>
          {{ $t('condo.new.description') }}
        </md-card-content>
        <md-card-actions>
          <md-button :href="getNewCondoLink()">{{ $t('form.create') }}</md-button>
        </md-card-actions>
      </md-card>
    </div>

    <md-snackbar :md-active.sync="showError">{{ $t('error.dataloading') }}<br />{{ latestError }}</md-snackbar>
  </div>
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
  },
  methods: {
    getNewCondoLink () {
      return '/hoa/' + this.hoaid + '/create'
    },
    getCondoLink (condoid) {
      return '/condominium/' + condoid + '/dashboard'
    }
  }
}
</script>
