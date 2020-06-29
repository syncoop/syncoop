<template>
  <div>
    <md-tabs>
      <md-tab id="tab-summary" :md-label="$t('meetings.assemblies')">
        <md-button class="md-primary md-raised">{{ $t('meeting') }}</md-button>
      </md-tab>
    </md-tabs>
    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
export default {
  name: 'Meetings',
  data: () => ({
    assemblies: [],
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getAssemblies(this.$route.params.condoid).then(
      (assemblies) => {
        this.assemblies = assemblies
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
