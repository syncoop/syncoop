<template>
  <div>
    <h2>{{ $t('hoa.title') }}</h2>
    <div class="md-layout">
      <md-card v-for="hoa in hoas" class="md-layout-item md-size-33 md-small-size-66" :key="hoa._id">
        <md-card-header>
          <md-card-header-text>
            <div class="md-title">{{ hoa.name }}</div>
            <div class="md-subhead">{{ hoa.name }}</div>
          </md-card-header-text>
        </md-card-header>
        <md-card-actions>
          <md-button @click="$router.push('/hoa/' + hoa._id + '/dashboard')">{{ $t('form.view') }}</md-button>
        </md-card-actions>
      </md-card>

      <md-card class="md-layout-item md-size-33 md-small-size-66 md-primary">
        <md-card-header>
          <div class="md-title">{{ $t('hoa.new.title') }}</div>
        </md-card-header>
        <md-card-content>
          {{ $t('hoa.new.description') }}
        </md-card-content>
        <md-card-actions>
          <md-button @click="$router.push('/user/create/hoa')">{{ $t('form.create') }}</md-button>
        </md-card-actions>
      </md-card>
    </div>

    <md-snackbar :md-active.sync="showError">{{ $t('error.dataloading') }}<br />{{ latestError }}</md-snackbar>
  </div>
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
