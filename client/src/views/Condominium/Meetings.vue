<template>
  <div>
    <md-tabs>
      <md-tab id="tab-summary" :md-label="$t('meeting.assemblies')">
        <md-button class="md-primary md-raised" @click="$router.push('/condominium/' + $route.params.condoid + '/meeting/create/ordinary')">{{ $t('meeting.assembly.createordinary') }}</md-button>
        <md-button class="md-accent md-raised">{{ $t('meeting.assembly.createextraordinary') }}</md-button>

        <md-table v-model="assemblies" md-sort="date" md-sort-order="desc" md-card>
          <md-table-row slot="md-table-row" slot-scope="{ item }">
            <md-table-cell :md-label="$t('meeting.assembly.label')" md-sort-by="label">{{ item.label }}</md-table-cell>
            <md-table-cell :md-label="$t('meeting.assembly.date')" md-sort-by="date">{{ new Date(item.date).toLocaleString() }}</md-table-cell>
            <md-table-cell :md-label="$t('meeting.assembly.type')" md-sort-by="type">{{ $t('meeting.assembly.' + item.type) }}</md-table-cell>
            <md-table-cell :md-label="$t('meeting.assembly.state')" md-sort-by="state">{{ item.state }}</md-table-cell>
            <md-table-cell :md-label="$t('form.actions')"><md-button class="md-icon-button md-primary" @click="$router.push('/condominium/' + item.condo + '/meeting/' + item._id)"><md-icon>visibility</md-icon></md-button></md-table-cell>
          </md-table-row>
        </md-table>
      </md-tab>
    </md-tabs>
    <md-snackbar :md-active.sync="showError">{{ latestError }}</md-snackbar>
  </div>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'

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
